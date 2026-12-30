# Build the Windows-native Qwen runtime for the all-in-one installer.
# Run on x64 Windows with Git, CMake and the Visual Studio C++ build tools.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root 'dist/qwentts-src'
$out = Join-Path $root 'Qwen'
$commit = 'f7e9ad57e01b2fb6a3f55785d683e09a19cc0153'
New-Item -ItemType Directory -Force (Join-Path $root 'dist') | Out-Null
if (!(Test-Path $src)) {
    git clone https://github.com/ServeurpersoCom/qwentts.cpp.git $src
    if ($LASTEXITCODE -ne 0) { throw 'Could not obtain Qwen TTS source' }
}
git -C $src checkout --detach $commit
if ($LASTEXITCODE -ne 0) { throw 'Could not check out pinned Qwen source' }
git -C $src submodule update --init --recursive
if ($LASTEXITCODE -ne 0) { throw 'Could not fetch Qwen dependencies' }
cmake -S $src -B "$src/build-rocket" -A x64 -DBUILD_SHARED_LIBS=OFF -DGGML_BACKEND_DL=OFF -DGGML_NATIVE=OFF -DGGML_OPENMP=OFF -DGGML_CUDA=OFF -DGGML_VULKAN=OFF -DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded
if ($LASTEXITCODE -ne 0) { throw 'Qwen CMake setup failed' }
cmake --build "$src/build-rocket" --config Release --target qwen-tts
if ($LASTEXITCODE -ne 0) { throw 'Qwen compilation failed' }
New-Item -ItemType Directory -Force "$out/bin", "$out/models" | Out-Null
Copy-Item "$src/build-rocket/Release/qwen-tts.exe" "$out/bin/"
Get-ChildItem "$src/build-rocket/Release" -Filter '*.dll' | Copy-Item -Destination "$out/bin/"
Copy-Item "$src/LICENSE" "$out/LICENSE-engine"
Copy-Item "$src/ggml/LICENSE" "$out/LICENSE-ggml"
$base = 'https://huggingface.co/Serveurperso/Qwen3-TTS-GGUF/resolve/b7ee2e8c7459c3bea99da23e3d178125a7d1713c/'
$files = @{
    'qwen-talker-0.6b-customvoice-Q4_K_M.gguf' = 'b3a7e6613d80f8a703c06267fc1e94d48ce91932ab82ab6e31c50f4ca4868e1e'
    'qwen-tokenizer-12hz-Q4_K_M.gguf' = 'cf3788b4d50aaa665fb6e57c170396aae03a3555fea52d2b5d0cda902d658039'
}
foreach ($name in $files.Keys) {
    $dest = Join-Path "$out/models" $name
    if (!(Test-Path $dest) -or (Get-FileHash $dest -Algorithm SHA256).Hash.ToLower() -ne $files[$name]) {
        Invoke-WebRequest ($base + $name) -OutFile "$dest.part"
        if ((Get-FileHash "$dest.part" -Algorithm SHA256).Hash.ToLower() -ne $files[$name]) { throw "Qwen model failed hash verification: $name" }
        Move-Item -Force "$dest.part" $dest
    }
}
Invoke-WebRequest 'https://raw.githubusercontent.com/QwenLM/Qwen3-TTS/main/LICENSE' -OutFile "$out/LICENSE-model"
"Qwen3-TTS 0.6B Q4_K_M, Alibaba Qwen; GGUF conversion Serveurperso; engine $commit" | Set-Content "$out/NOTICE"
# Test native speech before offering this payload to the installer.
Push-Location "$out/bin"
try {
    'Hello. Rocket Dive is ready.' | .\qwen-tts.exe --model ../models/qwen-talker-0.6b-customvoice-Q4_K_M.gguf --codec ../models/qwen-tokenizer-12hz-Q4_K_M.gguf --speaker ryan --lang English --device CPU -o "$out/preview.wav"
    if ($LASTEXITCODE -ne 0 -or !(Test-Path "$out/preview.wav") -or (Get-Item "$out/preview.wav").Length -lt 44) { throw 'Qwen audio smoke test failed' }
    Remove-Item "$out/preview.wav"
} finally { Pop-Location }
