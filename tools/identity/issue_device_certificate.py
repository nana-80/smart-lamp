#!/usr/bin/env python3
"""Sign a device-generated CSR; keep the manufacturer private key off devices.

This is a factory/development tool. It does not provision the device and does
not establish that the CSR came from a genuine board. Verify that separately.
"""
import argparse
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import NameOID


def issue(csr_pem, device_id, root_pem, root_key_pem):
    if not re.fullmatch(r'[0-9a-f]{12}', device_id):
        raise ValueError('device ID must be 12 lowercase hexadecimal characters')
    csr=x509.load_pem_x509_csr(csr_pem)
    if not csr.is_signature_valid:
        raise ValueError('CSR signature is invalid')
    public=csr.public_key()
    if not isinstance(public,ec.EllipticCurvePublicKey) or not isinstance(public.curve,ec.SECP256R1):
        raise ValueError('device key must use P-256')
    root=x509.load_pem_x509_certificate(root_pem)
    key=serialization.load_pem_private_key(root_key_pem,password=None)
    if not isinstance(key,ec.EllipticCurvePrivateKey) or not isinstance(key.curve,ec.SECP256R1):
        raise ValueError('issuer key must use P-256')
    if key.public_key().public_numbers() != root.public_key().public_numbers():
        raise ValueError('issuer key does not match issuer certificate')
    if not root.extensions.get_extension_for_class(x509.BasicConstraints).value.ca:
        raise ValueError('issuer is not a CA')
    if not root.extensions.get_extension_for_class(x509.KeyUsage).value.key_cert_sign:
        raise ValueError('issuer cannot sign certificates')
    now=datetime.now(timezone.utc)
    expiry=min(now+timedelta(days=365),root.not_valid_after_utc)
    if expiry <= now or root.not_valid_before_utc > now:
        raise ValueError('issuer is not valid')
    hostname=f'euphoria-{device_id}.local'
    subject=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,hostname)])
    cert=(x509.CertificateBuilder().subject_name(subject).issuer_name(root.subject)
          .public_key(public).serial_number(x509.random_serial_number())
          .not_valid_before(now-timedelta(minutes=5)).not_valid_after(expiry)
          .add_extension(x509.BasicConstraints(ca=False,path_length=None),critical=True)
          .add_extension(x509.SubjectAlternativeName([x509.DNSName(hostname)]),critical=False)
          .add_extension(x509.KeyUsage(digital_signature=True,content_commitment=False,
              key_encipherment=False,data_encipherment=False,key_agreement=False,
              key_cert_sign=False,crl_sign=False,encipher_only=False,decipher_only=False),critical=True)
          .sign(key,hashes.SHA256()))
    return cert.public_bytes(serialization.Encoding.PEM)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    for option in ('csr','device-id','issuer-cert','issuer-key','out'):
        parser.add_argument('--'+option,required=True)
    args=parser.parse_args()
    result=issue(Path(args.csr).read_bytes(),args.device_id,Path(args.issuer_cert).read_bytes(),Path(args.issuer_key).read_bytes())
    target=Path(args.out)
    with target.open('xb') as output:
        output.write(result)


if __name__=='__main__':
    main()
