import UIKit
import Capacitor

@objc(OcifyBridgeViewController)
open class OcifyBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(OcifyNativeAudioPlugin())
    }

    override open func viewDidLoad() {
        super.viewDidLoad()
        if let scrollView = webView?.scrollView {
            scrollView.maximumZoomScale = 1.0
            scrollView.minimumZoomScale = 1.0
            scrollView.bouncesZoom = false
        }
    }
}
