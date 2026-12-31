// Runs the gate on the audio thread.
import { createGate } from "./gate.js";

class VoiceGate extends AudioWorkletProcessor {
  constructor() {
    super();
    this.gate = createGate(sampleRate);
  }
  process([[input]], [[output]]) {
    if (input) this.gate(input, output);
    return true;
  }
}
registerProcessor("voice-gate", VoiceGate);
