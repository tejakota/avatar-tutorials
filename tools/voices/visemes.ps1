# For each job in a JSON file ([{text, wav, out}]), speaks the text to wav with a built-in Windows voice
# and writes the mouth shape of every sound to out, as lines of "seconds shape". Works offline.
param([Parameter(Mandatory)][string]$Jobs)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
Add-Type -ReferencedAssemblies System.Speech -TypeDefinition @'
using System.Collections.Generic; using System.Globalization; using System.IO; using System.Speech.Synthesis;
public static class Visemes {
    public static void Run(string text, string wav, string dst) {
        var lines = new List<string>();
        using (var s = new SpeechSynthesizer()) {
            s.SelectVoiceByHints(VoiceGender.Male);
            s.VisemeReached += (o, e) => lines.Add(e.AudioPosition.TotalSeconds.ToString("F3", CultureInfo.InvariantCulture) + " " + e.Viseme);
            s.SetOutputToWaveFile(wav, new System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, System.Speech.AudioFormat.AudioBitsPerSample.Sixteen, System.Speech.AudioFormat.AudioChannel.Mono));  // reported times assume 16 kHz
            s.Speak(text);
            s.SetOutputToNull();
        }
        File.WriteAllLines(dst, lines);
    }
}
'@
foreach ($j in (Get-Content -LiteralPath $Jobs -Raw -Encoding UTF8 | ConvertFrom-Json)) { [Visemes]::Run($j.text, $j.wav, $j.out) }
