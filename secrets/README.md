# secrets/

Isi folder ini TIDAK di-commit (lihat `.gitignore`), kecuali file README ini.

Buat sebelum `docker compose up`:

```bash
openssl rand -base64 24 > secrets/db_password.txt
```
