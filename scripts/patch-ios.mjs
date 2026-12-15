import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const appDir = path.join(root, "ios", "App", "App");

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

function patchAppDelegate() {
  const delegatePath = path.join(appDir, "AppDelegate.swift");
  let swift = fs.readFileSync(delegatePath, "utf8");

  if (!swift.includes("import AVFoundation")) {
    swift = swift.replace("import UIKit", "import UIKit\nimport AVFoundation");
  }

  const audioHelper = `
    private var bgTaskId: UIBackgroundTaskIdentifier = .invalid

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

    private func registerAudioInterruptionObserver() {
        NotificationCenter.default.addObserver(
            forName: AVAudioSession.interruptionNotification,
            object: nil,
            queue: .main
        ) { [weak self] notification in
            guard
                let info = notification.userInfo,
                let typeVal = info[AVAudioSessionInterruptionTypeKey] as? UInt,
                let type = AVAudioSession.InterruptionType(rawValue: typeVal)
            else { return }
            if type == .ended {
                self?.configureBackgroundAudioSession()
            }
        }
    }

    private func keepAudioAliveOnBackground(_ application: UIApplication) {
        configureBackgroundAudioSession()
        if bgTaskId != .invalid {
            application.endBackgroundTask(bgTaskId)
            bgTaskId = .invalid
        }
        bgTaskId = application.beginBackgroundTask(withName: "OcifyAudioTransition") { [weak self] in
            if let id = self?.bgTaskId, id != .invalid {
                application.endBackgroundTask(id)
                self?.bgTaskId = .invalid
            }
        }
    }
`;

  if (!swift.includes("configureBackgroundAudioSession")) {
    swift = swift.replace(
      /(didFinishLaunchingWithOptions[\s\S]*?)(return true)/,
      "$1configureBackgroundAudioSession()\n        registerAudioInterruptionObserver()\n        $2"
    );
    swift = swift.replace(
      /func applicationDidEnterBackground\(_ application: UIApplication\) \{/,
      "func applicationDidEnterBackground(_ application: UIApplication) {\n        keepAudioAliveOnBackground(application)"
    );
    swift = swift.replace(
      /func applicationDidBecomeActive\(_ application: UIApplication\) \{/,
      "func applicationDidBecomeActive(_ application: UIApplication) {\n        configureBackgroundAudioSession()\n        if bgTaskId != .invalid {\n            application.endBackgroundTask(bgTaskId)\n            bgTaskId = .invalid\n        }"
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
patchAppDelegate();
patchAssets();
