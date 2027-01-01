PG=$(ls -d /usr/lib/postgresql/*/bin)
su postgres -c "$PG/pg_ctl -D /tmp/pg/d -l /tmp/pg/log -o '-k /tmp/pg' start" >/dev/null
