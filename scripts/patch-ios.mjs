import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const iosDir = process.env.OCIFY_IOS_DIR
  ? path.resolve(process.env.OCIFY_IOS_DIR)
  : path.join(root, "ios");
const appDir = path.join(iosDir, "App", "App");
const pbxprojPath = path.join(iosDir, "App", "App.xcodeproj", "project.pbxproj");

const APP_MARKETING_VERSION = "1.7.1";
const APP_BUILD_NUMBER = "8";

if (!fs.existsSync(appDir)) {
  console.error(`iOS project directory not found at ${appDir}. Run "npx cap add ios" first.`);
  process.exit(1);
}

function patchInfoPlist() {
  const plistPath = path.join(appDir, "Info.plist");
  let plist = fs.readFileSync(plistPath, "utf8");

  if (/<key>CFBundleDisplayName<\/key>/.test(plist)) {
    plist = plist.replace(
      /(<key>CFBundleDisplayName<\/key>\s*<string>)[^<]*(<\/string>)/,
      "$1Ocify$2"
    );
  }

  const additions = [];
  if (!plist.includes("<key>UIBackgroundModes</key>")) {
    additions.push(
      "\t<key>UIBackgroundModes</key>\n\t<array>\n\t\t<string>audio</string>\n\t</array>"
    );
  }
  if (!plist.includes("<key>NSAppTransportSecurity</key>")) {
    additions.push(
      "\t<key>NSAppTransportSecurity</key>\n\t<dict>\n\t\t<key>NSAllowsArbitraryLoads</key>\n\t\t<true/>\n\t</dict>"
    );
  }
  if (!plist.includes("<key>UIStatusBarStyle</key>")) {
    additions.push(
      "\t<key>UIStatusBarStyle</key>\n\t<string>UIStatusBarStyleLightContent</string>"
    );
  }
  if (!plist.includes("<key>ITSAppUsesNonExemptEncryption</key>")) {
    additions.push("\t<key>ITSAppUsesNonExemptEncryption</key>\n\t<false/>");
  }

  if (additions.length > 0) {
    const closingIdx = plist.lastIndexOf("</dict>");
    if (closingIdx < 0) {
      throw new Error("Malformed Info.plist: missing </dict>");
    }
    plist = `${plist.slice(0, closingIdx)}${additions.join("\n")}\n${plist.slice(closingIdx)}`;
  }

  fs.writeFileSync(plistPath, plist, "utf8");
  console.log("Patched Info.plist with UIBackgroundModes=audio and Ocify metadata.");
}

function patchNativeSwiftFiles() {
  const nativeSrcDir = path.join(root, "ios-native");
  const swiftFiles = [
    {
      name: "OcifyNativeAudioPlugin.swift",
      fileRefId: "A10C1F012600000000000001",
      buildFileId: "A10C1F022600000000000002",
    },
    {
      name: "OcifyBridgeViewController.swift",
      fileRefId: "A10C1F032600000000000003",
      buildFileId: "A10C1F042600000000000004",
    },
  ];

  for (const file of swiftFiles) {
    const src = path.join(nativeSrcDir, file.name);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing native Swift source file: ${src}`);
    }
    fs.copyFileSync(src, path.join(appDir, file.name));
  }

  if (!fs.existsSync(pbxprojPath)) {
    throw new Error(`Missing Xcode project file: ${pbxprojPath}`);
  }

  let pbx = fs.readFileSync(pbxprojPath, "utf8");

  for (const file of swiftFiles) {
    const refDecl = `${file.fileRefId} /* ${file.name} */ = {isa = PBXFileReference;`;
    if (!pbx.includes(refDecl)) {
      const refEntry = `\t\t${file.fileRefId} /* ${file.name} */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = ${file.name}; sourceTree = "<group>"; };\n`;
      const marker = "/* End PBXFileReference section */";
      if (!pbx.includes(marker)) throw new Error("Malformed project.pbxproj: missing PBXFileReference end");
      pbx = pbx.replace(marker, `${refEntry}${marker}`);
    }

    const buildDecl = `${file.buildFileId} /* ${file.name} in Sources */ = {isa = PBXBuildFile;`;
    if (!pbx.includes(buildDecl)) {
      const buildEntry = `\t\t${file.buildFileId} /* ${file.name} in Sources */ = {isa = PBXBuildFile; fileRef = ${file.fileRefId} /* ${file.name} */; };\n`;
      const marker = "/* End PBXBuildFile section */";
      if (!pbx.includes(marker)) throw new Error("Malformed project.pbxproj: missing PBXBuildFile end");
      pbx = pbx.replace(marker, `${buildEntry}${marker}`);
    }

    const groupEntry = `\t\t\t\t${file.fileRefId} /* ${file.name} */,`;
    if (!pbx.includes(groupEntry)) {
      const anchor = /(\t\t\t\t[0-9A-F]{24} \/\* AppDelegate\.swift \*\/,)/;
      if (!anchor.test(pbx)) throw new Error("Malformed project.pbxproj: missing AppDelegate.swift in PBXGroup");
      pbx = pbx.replace(anchor, `$1\n${groupEntry}`);
    }

    const sourcesEntry = `\t\t\t\t${file.buildFileId} /* ${file.name} in Sources */,`;
    if (!pbx.includes(sourcesEntry)) {
      const anchor = /(\t\t\t\t[0-9A-F]{24} \/\* AppDelegate\.swift in Sources \*\/,)/;
      if (!anchor.test(pbx)) {
        throw new Error("Malformed project.pbxproj: missing AppDelegate.swift in PBXSourcesBuildPhase");
      }
      pbx = pbx.replace(anchor, `$1\n${sourcesEntry}`);
    }
  }

  pbx = pbx.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${APP_MARKETING_VERSION};`);
  pbx = pbx.replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${APP_BUILD_NUMBER};`);

  fs.writeFileSync(pbxprojPath, pbx, "utf8");
  console.log("Registered OcifyNativeAudioPlugin.swift & OcifyBridgeViewController.swift in project.pbxproj.");

  const mainStoryboardPath = path.join(appDir, "Base.lproj", "Main.storyboard");
  if (!fs.existsSync(mainStoryboardPath)) {
    throw new Error(`Missing Main.storyboard at ${mainStoryboardPath}`);
  }
  let sb = fs.readFileSync(mainStoryboardPath, "utf8");
  if (!sb.includes('customClass="OcifyBridgeViewController"')) {
    const targetPattern = /customClass="CAPBridgeViewController"\s+customModule="Capacitor"/;
    if (!targetPattern.test(sb)) {
      throw new Error("Malformed Main.storyboard: CAPBridgeViewController customClass not found");
    }
    sb = sb.replace(
      targetPattern,
      'customClass="OcifyBridgeViewController" customModule="App" customModuleProvider="target"'
    );
    fs.writeFileSync(mainStoryboardPath, sb, "utf8");
  }
  console.log("Wired Main.storyboard root controller to OcifyBridgeViewController.");
}

function patchAppDelegate() {
  const delegatePath = path.join(appDir, "AppDelegate.swift");
  let swift = fs.readFileSync(delegatePath, "utf8");

  if (!swift.includes("import AVFoundation")) {
    swift = swift.replace("import UIKit", "import UIKit\nimport AVFoundation");
  }

  const audioHelper = `
    private func configureBackgroundAudioSession() {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default, options: [])
            try session.setActive(true)
            UIApplication.shared.beginReceivingRemoteControlEvents()
        } catch {
            print("Ocify AVAudioSession error: \\(error)")
        }
    }
`;

  if (!swift.includes("configureBackgroundAudioSession")) {
    swift = swift.replace(
      /(didFinishLaunchingWithOptions[\s\S]*?)(return true)/,
      "$1configureBackgroundAudioSession()\n        $2"
    );
    swift = swift.replace(
      /func applicationDidBecomeActive\(_ application: UIApplication\) \{/,
      "func applicationDidBecomeActive(_ application: UIApplication) {\n        configureBackgroundAudioSession()"
    );
    const lastBrace = swift.lastIndexOf("}");
    if (lastBrace < 0) {
      throw new Error("Malformed AppDelegate.swift");
    }
    swift = `${swift.slice(0, lastBrace)}${audioHelper}\n}\n`;
  }

  fs.writeFileSync(delegatePath, swift, "utf8");
  console.log("Patched AppDelegate.swift with AVAudioSession .playback background support.");
}

function patchAssets() {
  const iconSrc = path.join(root, "ios-assets", "AppIcon-1024.png");
  const iconSetDir = path.join(appDir, "Assets.xcassets", "AppIcon.appiconset");
  if (fs.existsSync(iconSrc) && fs.existsSync(iconSetDir)) {
    const destIcon = path.join(iconSetDir, "AppIcon-512@2x.png");
    fs.copyFileSync(iconSrc, destIcon);
    const contentsJson = {
      images: [
        {
          filename: "AppIcon-512@2x.png",
          idiom: "universal",
          platform: "ios",
          size: "1024x1024",
        },
      ],
      info: {
        author: "xcode",
        version: 1,
      },
    };
    fs.writeFileSync(
      path.join(iconSetDir, "Contents.json"),
      JSON.stringify(contentsJson, null, 2),
      "utf8"
    );
    console.log("Installed 1024x1024 Ocify AppIcon.");
  }

  const splashSrc = path.join(root, "ios-assets", "Splash-1024.png");
  const splashSetDir = path.join(appDir, "Assets.xcassets", "Splash.imageset");
  if (fs.existsSync(splashSrc) && fs.existsSync(splashSetDir)) {
    for (const file of fs.readdirSync(splashSetDir)) {
      if (file.endsWith(".png")) {
        fs.copyFileSync(splashSrc, path.join(splashSetDir, file));
      }
    }
    console.log("Installed warm charcoal Splash.imageset artwork.");
  }

  const storyboardPath = path.join(appDir, "Base.lproj", "LaunchScreen.storyboard");
  if (fs.existsSync(storyboardPath)) {
    let sb = fs.readFileSync(storyboardPath, "utf8");
    sb = sb.replace(
      /<color key="backgroundColor"[^>]*\/>/g,
      '<color key="backgroundColor" red="0.07450980392" green="0.06666666667" blue="0.06274509804" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>'
    );
    fs.writeFileSync(storyboardPath, sb, "utf8");
    console.log("Matched LaunchScreen.storyboard background to #131110.");
  }
}

patchInfoPlist();
patchNativeSwiftFiles();
patchAppDelegate();
patchAssets();
