from pathlib import Path
import sys
from datetime import datetime, timedelta, timezone
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import NameOID

out=Path(sys.argv[1]) if len(sys.argv)>1 else Path('verifier-fixture')
out.mkdir(parents=True,exist_ok=True)
now=datetime.now(timezone.utc)
root_key=ec.generate_private_key(ec.SECP256R1())
device_key=ec.generate_private_key(ec.SECP256R1())
root_name=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,'Temporary test root')])
device_name=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,'Temporary test lamp')])
root=(x509.CertificateBuilder().subject_name(root_name).issuer_name(root_name).public_key(root_key.public_key()).serial_number(1).not_valid_before(now-timedelta(days=1)).not_valid_after(now+timedelta(days=2)).add_extension(x509.BasicConstraints(ca=True,path_length=0),critical=True).add_extension(x509.KeyUsage(digital_signature=True,content_commitment=False,key_encipherment=False,data_encipherment=False,key_agreement=False,key_cert_sign=True,crl_sign=True,encipher_only=False,decipher_only=False),critical=True).sign(root_key,hashes.SHA256()))
device=(x509.CertificateBuilder().subject_name(device_name).issuer_name(root_name).public_key(device_key.public_key()).serial_number(2).not_valid_before(now-timedelta(days=1)).not_valid_after(now+timedelta(days=1)).add_extension(x509.BasicConstraints(ca=False,path_length=None),critical=True).add_extension(x509.SubjectAlternativeName([x509.DNSName('euphoria-0123456789ab.local')]),critical=False).add_extension(x509.KeyUsage(digital_signature=True,content_commitment=False,key_encipherment=False,data_encipherment=False,key_agreement=False,key_cert_sign=False,crl_sign=False,encipher_only=False,decipher_only=False),critical=True).sign(root_key,hashes.SHA256()))
transcript=b'euphoria-enrollment-v2'+b'0123456789ab'+bytes([1])*32+bytes([2])*32+bytes([3])*32+bytes([4])*32
(out/'root.der').write_bytes(root.public_bytes(serialization.Encoding.DER))
(out/'device.der').write_bytes(device.public_bytes(serialization.Encoding.DER))
(out/'signature.der').write_bytes(device_key.sign(transcript,ec.ECDSA(hashes.SHA256())))
(out/'device-test-key.der').write_bytes(device_key.private_bytes(serialization.Encoding.DER,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()))
selfsigned=(x509.CertificateBuilder().subject_name(device_name).issuer_name(device_name).public_key(device_key.public_key()).serial_number(3).not_valid_before(now-timedelta(days=1)).not_valid_after(now+timedelta(days=2)).add_extension(x509.BasicConstraints(ca=False,path_length=None),critical=True).add_extension(x509.SubjectAlternativeName([x509.DNSName('euphoria-0123456789ab.local')]),critical=False).sign(device_key,hashes.SHA256()))
(out/'selfsigned.der').write_bytes(selfsigned.public_bytes(serialization.Encoding.DER))
