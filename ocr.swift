// Minimal macOS Vision OCR helper used by the Lens reader.
//
// Usage: ocr <image.png|image.jpg>
// Output: JSON array of { text, x, y, w, h } with normalized boxes
// (origin at the bottom-left, matching Vision's coordinate system).
import Foundation
import Vision
import ImageIO

guard CommandLine.arguments.count > 1 else {
  FileHandle.standardError.write("usage: ocr <image>\n".data(using: .utf8)!)
  exit(2)
}
let path = CommandLine.arguments[1]
let url = URL(fileURLWithPath: path) as CFURL
guard let source = CGImageSourceCreateWithURL(url, nil),
      let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
  FileHandle.standardError.write("cannot load image\n".data(using: .utf8)!)
  exit(3)
}
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.recognitionLanguages = ["zh-Hans", "en-US"]
request.usesLanguageCorrection = true
let handler = VNImageRequestHandler(cgImage: image, options: [:])
do {
  try handler.perform([request])
} catch {
  FileHandle.standardError.write("ocr failed: \(error)\n".data(using: .utf8)!)
  exit(4)
}
var rows: [[String: Any]] = []
for observation in (request.results ?? []) {
  guard let candidate = observation.topCandidates(1).first else { continue }
  let box = observation.boundingBox
  rows.append([
    "text": candidate.string,
    "x": box.origin.x,
    "y": box.origin.y,
    "w": box.size.width,
    "h": box.size.height,
  ])
}
let data = try JSONSerialization.data(withJSONObject: rows, options: [])
FileHandle.standardOutput.write(data)
