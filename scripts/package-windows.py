"""Create separate, verified ZIP files for forwarding the Windows builds."""
from pathlib import Path
import hashlib
import json
import sys
import zipfile

sys.stdout.reconfigure(encoding='utf-8')

project = Path(__file__).resolve().parent.parent
version = json.loads((project / 'package.json').read_text(encoding='utf-8'))['version']
directory = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else project / 'releases' / 'windows'
instructions = (project / 'desktop' / 'WINDOWS使用说明.txt').read_text(encoding='utf-8')
results = []

def checksum(source):
    digest = hashlib.sha256()
    for block in iter(lambda: source.read(1024 * 1024), b''):
        digest.update(block)
    return digest.hexdigest()

for suffix, label in [('Setup', '安装版'), ('Portable', '免安装版')]:
    executable = directory / f'KlineViewer-{version}-Windows-x64-{suffix}.exe'
    with executable.open('rb') as source:
        if source.read(2) != b'MZ':
            raise ValueError(f'Not a Windows executable: {executable}')
    with executable.open('rb') as source:
        binary_hash = checksum(source)
    stem = f'K线查看器-{version}-Windows-{label}-x64'
    archive = directory / f'{stem}.zip'
    with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as package:
        package.write(executable, f'{stem}/{executable.name}')
        package.writestr(f'{stem}/使用说明.txt', instructions)
        package.writestr(f'{stem}/SHA256SUMS.txt', f'{binary_hash}  {executable.name}\n')
    with zipfile.ZipFile(archive) as package:
        assert package.testzip() is None, f'Corrupt ZIP: {archive}'
        with package.open(f'{stem}/{executable.name}') as source:
            assert checksum(source) == binary_hash
    with archive.open('rb') as source:
        archive_hash = checksum(source)
    archive.with_suffix('.zip.sha256').write_text(f'{archive_hash}  {archive.name}\n', encoding='utf-8')
    results.append({'variant': label, 'file': str(archive), 'bytes': archive.stat().st_size, 'sha256': archive_hash, 'exeSha256': binary_hash})

(directory / 'windows-packages.json').write_text(json.dumps(results, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps(results, ensure_ascii=False))
