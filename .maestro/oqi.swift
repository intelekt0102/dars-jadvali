// Ekran suratidagi matnni o'qiydi: swift oqi.swift rasm.png ...
import AppKit
import Vision

for path in CommandLine.arguments.dropFirst() {
  guard let image = NSImage(contentsOfFile: path)?.cgImage(forProposedRect: nil, context: nil, hints: nil) else { continue }
  let request = VNRecognizeTextRequest()
  request.usesLanguageCorrection = false
  try? VNImageRequestHandler(cgImage: image).perform([request])
  let text = (request.results ?? []).compactMap { box -> String? in
    guard let word = box.topCandidates(1).first?.string else { return nil }
    return "\(word) [\(Int(box.boundingBox.midX * 100)),\(Int((1 - box.boundingBox.midY) * 100))]"
  }.joined(separator: " / ")
  print("::notice::\((path as NSString).lastPathComponent): \(text.prefix(900))")
}
