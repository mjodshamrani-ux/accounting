// Sends one synthetic report through the page in the system's WebKit, Safari's
// engine. Local pages only: the origin comes from safari.mjs on this device.
import AppKit
import WebKit

let planted = CommandLine.arguments.last == "planted"
let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 390, height: 844), configuration: {
  let setup = WKWebViewConfiguration()
  setup.websiteDataStore = .nonPersistent()
  // The planted fault is the request setting that made Safari hide the page's address.
  if planted {
    setup.userContentController.addUserScript(WKUserScript(
      source: "const send = window.fetch; window.fetch = (path, how) => send(path, { ...how, mode: 'same-origin' });",
      injectionTime: .atDocumentStart, forMainFrameOnly: true))
  }
  return setup
}())
let window = NSWindow(contentRect: view.frame, styleMask: [.borderless], backing: .buffered, defer: false)
window.contentView = view

let journey = """
const until = async (find) => {
  for (let i = 0; i < 100; i++) {
    const found = find();
    if (found) return found;
    await new Promise(next => setTimeout(next, 100));
  }
  throw new Error('waited too long');
};
const button = label => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === label);
(await until(() => button('تعذر تشغيل التطبيق'))).click();
(await until(() => document.querySelector('input[type=checkbox]'))).click();
document.querySelector('button[type=submit]').click();
(await until(() => button('أوافق وأرسل البلاغ'))).click();
await until(() => !document.querySelector('main').inert && (document.getElementById('id') || document.getElementById('notice').textContent));
return document.body.innerText.includes('وصل بلاغك') ? 'received' : 'refused';
"""

Task { @MainActor in
  view.load(URLRequest(url: URL(string: CommandLine.arguments[1])!))
  for _ in 0..<150 where view.isLoading || view.url == nil { try? await Task.sleep(nanoseconds: 100_000_000) }
  do {
    let outcome = try await view.callAsyncJavaScript(journey, arguments: [:], in: nil, contentWorld: .page)
    print(outcome as? String ?? "no answer")
    exit(0)
  } catch {
    print("stopped: \(error)")
    exit(1)
  }
}
NSApplication.shared.setActivationPolicy(.accessory)
NSApplication.shared.run()
