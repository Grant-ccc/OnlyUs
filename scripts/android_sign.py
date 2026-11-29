"""Keep a private Android signing key on this PC and sign verified CI artifacts."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import secrets
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SIGNING = ROOT / '.local' / 'android-signing'
IMAGE = 'eclipse-temurin:21-jdk'


def run(arguments):
    try:
        return subprocess.run(arguments, capture_output=True, check=True, timeout=120).stdout.decode('utf-8')
    except (subprocess.SubprocessError, OSError) as error:
        raise ValueError('签名工具未能完成操作。请检查 Docker 和 eclipse-temurin:21-jdk 镜像。') from error


def java(*arguments, writable=False, bundle=None):
    command = ['docker', 'run', '--rm', '--network=none', '--read-only',
               '--cap-drop=ALL', '--security-opt=no-new-privileges',
               '--mount', f'type=bind,source={SIGNING},target=/signing' + ('' if writable else ',readonly')]
    if bundle:
        command += ['--mount', f'type=bind,source={bundle},target=/bundle,readonly']
    return command + [IMAGE, *arguments]


def certificate_fingerprint():
    # Export is public certificate data. The password stays in the mounted private file.
    result = run(java('keytool', '-exportcert', '-rfc', '-keystore', '/signing/trial.p12',
                      '-alias', 'by-your-side', '-storepass:file', '/signing/password.txt'))
    import base64
    pem = re.search(r'-----BEGIN CERTIFICATE-----\s*(.*?)\s*-----END CERTIFICATE-----', result, re.S)
    if not pem:
        raise ValueError('无法读取签名证书。')
    return sha256(base64.b64decode(pem[1])).hexdigest()


def initialize():
    SIGNING.mkdir(parents=True, exist_ok=True)
    files = [SIGNING / name for name in ('trial.p12', 'password.txt', 'certificate-sha256.txt')]
    if any(path.exists() for path in files):
        if not all(path.is_file() for path in files):
            raise ValueError('签名文件不完整。请恢复原签名备份，勿重新生成。')
        verify_key()
        print('已保留并核对现有签名密钥。')
        return
    with files[1].open('x', encoding='utf-8') as password:
        password.write(secrets.token_urlsafe(48) + '\n')
    run(java('keytool', '-genkeypair', '-noprompt', '-storetype', 'PKCS12',
             '-keystore', '/signing/trial.p12', '-storepass:file', '/signing/password.txt',
             '-alias', 'by-your-side', '-keyalg', 'RSA', '-keysize', '3072',
             '-validity', '10000', '-dname', 'CN=By Your Side Private Trial', writable=True))
    files[2].write_text(certificate_fingerprint() + '\n', encoding='utf-8')
    print('已生成固定签名。请将 .local/android-signing 整个目录备份到私人位置。')


def verify_key():
    try:
        expected = (SIGNING / 'certificate-sha256.txt').read_text().strip()
    except OSError as error:
        raise ValueError('请先运行 npm run android:key。') from error
    if not re.fullmatch('[0-9a-f]{64}', expected) or certificate_fingerprint() != expected:
        raise ValueError('本机签名证书与记录不一致。请核对原密钥备份。')
    return expected


def fingerprint(report):
    matches = re.findall(r'^.*certificate SHA-256 digest: ([0-9a-f]{64})\s*$', report, re.M)
    if not re.search(r'^Number of signers: 1\s*$', report, re.M) or len(set(matches)) != 1:
        raise ValueError('安装包签名校验结果不受支持。')
    return matches[0]


def sign(bundle):
    expected = verify_key()
    bundle = bundle.resolve(strict=True)
    metadata = json.loads((bundle / 'manifest.json').read_text())
    names = ('app-release-unsigned.apk', 'apksigner.jar', 'package.txt')
    for name in names:
        if sha256((bundle / name).read_bytes()).hexdigest() != metadata['sha256'][name]:
            raise ValueError('构建制品校验失败。')
    version = metadata['versionCode']
    commit = metadata['commit']
    if type(version) is not int or not 2 <= version < 2100000000 or not re.fullmatch('[0-9a-f]{40}', commit):
        raise ValueError('构建版本格式不正确。')
    package = (bundle / 'package.txt').read_text()
    if not package.startswith(f"package: name='app.byourside.companion' versionCode='{version}' "):
        raise ValueError('安装包身份或版本与记录不符。')
    output = ROOT / '.local' / 'android' / f'signed-{version}-{commit[:7]}'
    output.mkdir(parents=True, exist_ok=True)
    destination = output / '在你身边.apk'
    if destination.exists():
        raise ValueError('该版本已存在。请保留原安装包或使用新的构建版本。')
    # A temporary output is renamed only after apksigner verifies its actual signer.
    with tempfile.TemporaryDirectory(dir=output) as directory:
        temporary = Path(directory)
        command = java('java', '-jar', '/bundle/apksigner.jar', 'sign', '--ks', '/signing/trial.p12',
                       '--ks-key-alias', 'by-your-side', '--ks-pass', 'file:/signing/password.txt',
                       '--v4-signing-enabled', 'false', '--out', '/out/signed.apk',
                       '/bundle/app-release-unsigned.apk', bundle=bundle)
        command[2:2] = ['--mount', f'type=bind,source={temporary},target=/out']
        run(command)
        verify = java('java', '-jar', '/bundle/apksigner.jar', 'verify', '--verbose', '--print-certs',
                      '/out/signed.apk', bundle=bundle)
        verify[2:2] = ['--mount', f'type=bind,source={temporary},target=/out,readonly']
        if fingerprint(run(verify)) != expected:
            raise ValueError('安装包与固定签名不匹配。')
        (temporary / 'signed.apk').replace(destination)
    (output / 'receipt.json').write_text(json.dumps({
        'commit': commit, 'versionCode': version, 'certificateSha256': expected,
        'apkSha256': sha256(destination.read_bytes()).hexdigest(),
    }, indent=2), encoding='utf-8')
    print(f'签名和校验完成。版本 {version}，安装包 {destination}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_subparsers(dest='mode', required=True)
    modes.add_parser('init')
    modes.add_parser('sign').add_argument('bundle', type=Path)
    args = parser.parse_args()
    try:
        initialize() if args.mode == 'init' else sign(args.bundle)
    except (ValueError, OSError, KeyError, TypeError) as error:
        parser.exit(1, f'{error}\n')


if __name__ == '__main__':
    main()
