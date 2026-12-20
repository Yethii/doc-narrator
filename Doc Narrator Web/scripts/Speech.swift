import AVFoundation
import Foundation

// A private pipe carries each sentence's mono PCM followed by its boundary.
// No document paths, text on the command line, or intermediate audio files.
let lines = try JSONDecoder().decode([String].self, from: FileHandle.standardInput.readDataToEndOfFile())
let voice = AVSpeechSynthesisVoice.speechVoices().first { $0.name == "Samantha" && $0.language == "en-US" }
guard let voice else { exit(1) }
if CommandLine.arguments.contains("--check") { exit(0) }
let speech = AVSpeechSynthesizer()
let output = FileHandle.standardOutput
var index = 0
var pcm = Data()
func finishLine() {
    var size = UInt32(pcm.count).littleEndian
    output.write(Data(bytes: &size, count: 4))
    output.write(pcm)
    pcm.removeAll(keepingCapacity: true)
    index += 1
    DispatchQueue.main.async { speak() }
}
func speak() {
    if index == lines.count { exit(0) }
    if lines[index].isEmpty { finishLine(); return }
    let utterance = AVSpeechUtterance(string: lines[index])
    utterance.voice = voice
    // Some system voices emit several zero-length buffers at the end. Consume
    // a single terminal callback for this utterance before scheduling the next.
    var finished = false
    speech.write(utterance) { raw in
        guard !finished else { return }
        guard let buffer = raw as? AVAudioPCMBuffer else { exit(1) }
        if buffer.frameLength == 0 { finished = true; finishLine(); return }
        guard buffer.format.sampleRate == 22050, let source = buffer.floatChannelData?[0] else { exit(1) }
        let samples = UnsafeBufferPointer(start: source, count: Int(buffer.frameLength))
        let data = samples.map { Int16(max(-32768, min(32767, $0 * 32767))) }
        data.withUnsafeBytes { pcm.append(contentsOf: $0) }
    }
}
speak()
RunLoop.main.run()
