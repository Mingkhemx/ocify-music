$ErrorActionPreference = 'Stop'
$cargoBin = Join-Path $env:USERPROFILE ".cargo\bin"
$linkerBin = Join-Path $env:USERPROFILE ".local\llvm-linker\bin"
foreach ($dir in @($linkerBin, $cargoBin)) {
    if (Test-Path $dir) {
        $env:PATH = "$dir;$env:PATH"
    }
}
$env:CARGO_INCREMENTAL = "0"
$port = if ($env:OCIFY_PORT) { $env:OCIFY_PORT } else { "3030" }
Write-Host "Menjalankan Ocify Music di http://127.0.0.1:$port ..."
cargo run -j 1
