param([string]$Version)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$projectRoot=Split-Path $PSScriptRoot -Parent
if(!$Version){$Version=(Get-Content -LiteralPath (Join-Path $projectRoot 'package.json') -Encoding UTF8 -Raw | ConvertFrom-Json).version}
$dest=Join-Path $projectRoot 'dist'
function Get-ProjectRelative([string]$base,[string]$full){
  $baseUri=[Uri]([IO.Path]::GetFullPath($base).TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar)
  $fileUri=[Uri][IO.Path]::GetFullPath($full)
  return [Uri]::UnescapeDataString($baseUri.MakeRelativeUri($fileUri).ToString())
}
function New-ProjectArchive([string]$target,[string]$base,[string[]]$entries){
  $stream=[IO.File]::Open($target,[IO.FileMode]::Create)
  $zip=[IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create)
  try{foreach($entry in $entries){$full=Join-Path $base $entry;$files=if(Test-Path -LiteralPath $full -PathType Leaf){Get-Item -LiteralPath $full}else{Get-ChildItem -LiteralPath $full -File -Recurse};foreach($file in $files){if($file.FullName -match '[\\/]__pycache__[\\/]'){continue};$relative=Get-ProjectRelative $base $file.FullName;if($relative -eq 'src/assets/legacy-style-literal.txt'){continue};[IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$file.FullName,$relative,[IO.Compression.CompressionLevel]::Optimal) | Out-Null}}}finally{$zip.Dispose();$stream.Dispose()}
}
New-ProjectArchive (Join-Path $dest "Aozora_Director_System_V$Version.tpg") (Join-Path $dest 'plugin') @('.')
New-ProjectArchive (Join-Path $dest "Aozora_Director_${Version}_source.zip") $projectRoot @('src','scripts','tests','docs/marketplace-copy.md','docs/2.7.0-release.md','docs/2.7.1-test.md','docs/2.7.2-test.md','docs/2.7.3-test.md','docs/2.7.4-test.md','docs/2.7.5-test.md','docs/2.7.6-test.md','docs/2.7.7-test.md','docs/2.7.8-test.md','docs/2.7.9-test.md','docs/2.7.10-test.md','docs/2.8.0-test.md','docs/2.8.1-test.md','docs/2.8.2-test.md','docs/2.8.3-test.md','docs/2.8.4-release.md','docs/2.8.5-release.md','docs/2.8.6-test.md','docs/2.8.7-test.md','docs/2.8.8-test.md','docs/2.8.9-test.md','docs/2.8.10-test.md','docs/2.9.0-release.md','docs/2.9.1-test.md','docs/2.9.1-release.md','docs/2.9.2-test.md','docs/2.9.3-test.md','docs/2.9.4-test.md','docs/2.9.5-release.md','package.json','README.md','THIRD_PARTY_NOTICES.txt')
Get-Item -LiteralPath (Join-Path $dest "Aozora_Director_System_V$Version.tpg"),(Join-Path $dest "Aozora_Director_${Version}_source.zip") | Select-Object Name,Length
