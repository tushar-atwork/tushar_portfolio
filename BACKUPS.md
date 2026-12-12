# Backups and restore

## What needs backing up
| Data | Where | Notes |
|---|---|---|
| Content, settings, contact messages, audit log | MongoDB (`MONGODB_DB`) | Contains visitor names and emails: store dumps encrypted and private |
| Images | Cloudinary | The database stores only public ids |
| Secrets | Vercel environment variables | Keep a copy in a password manager, never in git |

`adminSessions` and `usageCounters` are temporary and do not need restoring.

## MongoDB
Paid Atlas tiers offer scheduled cloud backups; enable them there. Free tiers have none, so dump manually
(install MongoDB Database Tools), for example weekly and before any schema change:

```sh
mongodump --uri "$MONGODB_URI" --db "$MONGODB_DB" --gzip --archive=portfolio-YYYY-MM-DD.gz \
  --excludeCollection=adminSessions
mongorestore --uri "$TARGET_URI" --gzip --archive=portfolio-YYYY-MM-DD.gz
```

Restore into a new database first, point a Preview deployment at it, and check it before touching production.
Run `npm run db:setup` against a restored database so the unique and TTL indexes exist.

## Cloudinary
Keep your original image files. Turn on Cloudinary's automatic backup in the account settings if your plan has it.

## Test the restore
A backup that has never been restored is not verified. Try one restore before launch.
