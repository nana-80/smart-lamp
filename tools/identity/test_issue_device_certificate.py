from datetime import datetime, timedelta, timezone
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import NameOID
from issue_device_certificate import issue

now=datetime.now(timezone.utc)
rootkey=ec.generate_private_key(ec.SECP256R1())
name=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,'temporary root')])
root=(x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(rootkey.public_key()).serial_number(1).not_valid_before(now-timedelta(days=1)).not_valid_after(now+timedelta(days=2)).add_extension(x509.BasicConstraints(ca=True,path_length=0),critical=True).add_extension(x509.KeyUsage(digital_signature=True,content_commitment=False,key_encipherment=False,data_encipherment=False,key_agreement=False,key_cert_sign=True,crl_sign=True,encipher_only=False,decipher_only=False),critical=True).sign(rootkey,hashes.SHA256()))
key=ec.generate_private_key(ec.SECP256R1())
csr=x509.CertificateSigningRequestBuilder().subject_name(name).sign(key,hashes.SHA256())
rootpem=root.public_bytes(serialization.Encoding.PEM)
rootkeypem=rootkey.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption())
csrpem=csr.public_bytes(serialization.Encoding.PEM)
cert=x509.load_pem_x509_certificate(issue(csrpem,'0123456789ab',rootpem,rootkeypem))
assert cert.public_key().public_numbers()==key.public_key().public_numbers()
assert cert.extensions.get_extension_for_class(x509.SubjectAlternativeName).value.get_values_for_type(x509.DNSName)==['euphoria-0123456789ab.local']
for invalid in ('../x','0123456789AB','0123'):
    try: issue(csrpem,invalid,rootpem,rootkeypem)
    except ValueError: pass
    else: raise AssertionError('invalid ID accepted')
other=ec.generate_private_key(ec.SECP256R1()).private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption())
try: issue(csrpem,'0123456789ab',rootpem,other)
except ValueError: pass
else: raise AssertionError('wrong signing key accepted')
print('PASS: valid CSR issuance, invalid IDs and wrong signing key')
