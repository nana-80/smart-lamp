"""Prepare manufacturer trust assets and a fresh ESP32's factory NVS image.

Run on the private factory workstation. The output directory contains secret
material and must be protected by workstation filesystem permissions.
"""
import argparse
import csv
import hashlib
import subprocess
import sys
from pathlib import Path

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import NameOID
from issue_device_certificate import issue


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ('device-id', 'issuer-cert', 'issuer-key', 'nvs-generator', 'nvs-size', 'out'):
        parser.add_argument('--' + option, required=True)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--development-plaintext', action='store_true')
    mode.add_argument('--nvs-key', type=Path, help='Existing per-unit ESP-IDF NVS encryption key image')
    args = parser.parse_args()
    root = Path(args.issuer_cert).read_bytes()
    device_key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, args.device_id)])
    csr = x509.CertificateSigningRequestBuilder().subject_name(name).sign(device_key, hashes.SHA256())
    cert = issue(csr.public_bytes(serialization.Encoding.PEM), args.device_id, root, Path(args.issuer_key).read_bytes())
    key = device_key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.TraditionalOpenSSL,
                                   serialization.NoEncryption())
    if len(cert) >= 1536 or len(key) >= 512:
        raise ValueError('Factory credentials exceed firmware storage bounds')
    out = Path(args.out).resolve()
    out.mkdir(mode=0o700)
    public = out / 'android-assets'
    public.mkdir()
    root_cert = x509.load_pem_x509_certificate(root)
    (public / 'euphoria-manufacturer-root.pem').write_bytes(root_cert.public_bytes(serialization.Encoding.PEM))
    (public / 'euphoria-manufacturer-root.sha256').write_text(
        hashlib.sha256(root_cert.public_bytes(serialization.Encoding.DER)).hexdigest() + '\n', encoding='ascii')
    for filename, content in [('device.pem', cert), ('device-key.pem', key)]:
        with (out / filename).open('xb') as stream:
            stream.write(content)
    manifest = out / 'factory.csv'
    with manifest.open('x', newline='', encoding='ascii') as stream:
        csv.writer(stream).writerows([
            ('key','type','encoding','value'),
            ('euph-factory','namespace','',''),
            ('certificate','file','string','device.pem'),
            ('private-key','file','string','device-key.pem'),
        ])
    command = 'generate' if args.development_plaintext else 'encrypt'
    generator = [sys.executable, str(Path(args.nvs_generator).resolve()), command, manifest.name,
                 'factory-nvs.bin', args.nvs_size]
    if args.nvs_key:
        generator += ['--inputkey', str(args.nvs_key.resolve())]
    subprocess.run(generator, cwd=out, check=True)


if __name__ == '__main__':
    main()

