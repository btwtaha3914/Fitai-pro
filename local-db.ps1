$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$pg='C:\Program Files\PostgreSQL\18\bin'
$data=Join-Path $PSScriptRoot '.pgdata'
if (!(Test-Path "$data/PG_VERSION")) {
 if(Test-Path '.env'){throw 'Existing .env detected. Configure the existing database manually.'}
 $pw=[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(28))
 $tmp=New-TemporaryFile
 try {
  Set-Content -LiteralPath $tmp.FullName -Value $pw -Encoding ascii
  & "$pg/initdb.exe" -D $data --auth=scram-sha-256 --username=fitai_local "--pwfile=$($tmp.FullName)" --encoding=UTF8 --locale=C
  if($LASTEXITCODE){throw 'Database initialization failed'}
 } finally {Remove-Item -LiteralPath $tmp.FullName}
 Set-Content .env "DATABASE_URL=postgresql+psycopg://fitai_local:$pw@127.0.0.1:55438/postgres`nAPP_ORIGIN=http://127.0.0.1:3100`nCOOKIE_SECURE=false" -Encoding ascii
}
& "$pg/pg_ctl.exe" -D $data status
if($LASTEXITCODE){& "$pg/pg_ctl.exe" -D $data -l "$PSScriptRoot/postgres.log" -o "-h 127.0.0.1 -p 55438" -w start}

