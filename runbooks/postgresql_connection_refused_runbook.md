# Runbook: PostgreSQL Connection Refused (`PG_CONN_REFUSED`)

| Metadata | Details |
| :--- | :--- |
| **Service** | `aether-core-db` (PostgreSQL 16 Primary) |
| **Environment** | Production (`us-east-1`) |
| **Severity** | SEV-1 (Critical) |
| **Owner** | Data Platform & SRE Team (`#ops-data-platform`) |
| **Alert Name** | `PostgresConnectionRefusedHigh` |
| **Last Updated** | 2027-01-02 |

---

## 1. Overview & Symptoms
This runbook addresses alerts and incidents where application services fail to connect to the primary PostgreSQL database (`db-prod-01.internal.aetherpay.io:5432`) with a `connection refused` error.

### Common Symptoms
* Application logs show: `FATAL: could not connect to server: Connection refused` or `dial tcp 10.42.8.15:5432: connect: connection refused`.
* Elevated HTTP `500` / `503` error rates across checkout and ledger microservices.
* Prometheus metric `pg_up{instance="db-prod-01:9187"}` drops to `0`.

---

## 2. Initial Triage (First 5 Minutes)
1. **Acknowledge the alert** in PagerDuty to stop escalation noise.
2. **Post in `#incident-warroom`** to notify stakeholders that you are investigating `PG_CONN_REFUSED`.
3. **Verify network reachability** from a bastion host or an affected application pod:
   ```bash
   nc -zv db-prod-01.internal.aetherpay.io 5432
   ```
   * If it hangs/times out, suspect a **network, firewall, or security group** issue.
   * If it immediately returns `Connection refused`, the host is reachable, but **PostgreSQL is not listening** on port `5432` (service crashed, stopped, or bound to the wrong interface).

---

## 3. Root Cause Investigation

SSH into the database host (`ssh sre@db-prod-01.internal.aetherpay.io`) and run through the following checks in order:

### A. Check PostgreSQL Service Status
```bash
sudo systemctl status postgresql@16-main
```
* **If `inactive (dead)` or `failed`:** The database process has crashed or been stopped. Proceed to check logs and disk space before restarting.

### B. Check Disk Space (Common Crash Cause)
PostgreSQL will refuse to start or crash if the data volume (`/var/lib/postgresql`) or WAL volume (`/pg_wal`) is 100% full.
```bash
df -h /var/lib/postgresql /pg_wal /var/log
```
* If any mount is at `95%–100%`, do **not** restart PostgreSQL until space is freed.

### C. Inspect Recent Logs & OOM Killer
Check the PostgreSQL logs and system journal for fatal errors or Out-Of-Memory (OOM) kills:
```bash
sudo tail -n 100 /var/log/postgresql/postgresql-16-main.log
sudo dmesg -T | grep -i -E "oom|killed process"
```

### D. Verify Listening Address & Port
If the service *is* running (`active`), verify it is actually bound to the expected interface and port:
```bash
sudo ss -tulpn | grep 5432
```
* Expected output should show `0.0.0.0:5432` or `10.42.8.15:5432`.
* If it only shows `127.0.0.1:5432`, someone may have misconfigured `listen_addresses` in `postgresql.conf`.

---

## 4. Remediation Steps

### Scenario 1: Service Crashed (Disk Space Healthy)
1. Attempt a clean restart:
   ```bash
   sudo systemctl start postgresql@16-main
   ```
2. Monitor the startup logs to ensure crash recovery completes cleanly:
   ```bash
   sudo journalctl -u postgresql@16-main -f
   ```
   Look for: `database system is ready to accept connections`.

### Scenario 2: Disk Full on `/pg_wal` or `/var/log`
1. **Never manually delete files inside `/var/lib/postgresql/16/main/pg_wal`!** Doing so will corrupt the database.
2. Clear old compressed application/system logs first if `/var/log` is shared:
   ```bash
   sudo journalctl --vacuum-time=2d
   ```
3. If `/pg_wal` is full due to a stalled replica or broken WAL archiving (`archive_command` failing), expand the EBS volume via AWS Console / Terraform, then resize the filesystem:
   ```bash
   sudo growpart /dev/nvme1n1 1
   sudo resize2fs /dev/nvme1n1p1
   ```
4. Once space is available, start PostgreSQL (`sudo systemctl start postgresql@16-main`).

### Scenario 3: `listen_addresses` Misconfiguration
1. Open `/etc/postgresql/16/main/postgresql.conf` and verify:
   ```ini
   listen_addresses = '*'
   port = 5432
   ```
2. Restart the service for `listen_addresses` changes to take effect:
   ```bash
   sudo systemctl restart postgresql@16-main
   ```

### Scenario 4: Primary Host Unrecoverable (Failover)
If `db-prod-01` cannot be recovered within 10 minutes, initiate a manual failover to the warm standby (`db-prod-02`):
```bash
# Run on db-prod-02
sudo -u postgres /usr/lib/postgresql/16/bin/pg_ctl promote -D /var/lib/postgresql/16/main
```
Update the internal DNS CNAME `db-primary.internal.aetherpay.io` to point to `db-prod-02` via the `infra-dns` Terraform pipeline.

---

## 5. Verification & Post-Incident Actions
1. **Verify Connectivity:**
   ```bash
   psql -h db-prod-01.internal.aetherpay.io -U healthcheck -d aether_core -c "SELECT now();"
   ```
2. **Check Dashboards:** Confirm `pg_up == 1` and active connections/TPS have returned to baseline on the *PostgreSQL Overview* Grafana dashboard.
3. **Update Stakeholders:** Post an all-clear message in `#incident-warroom`.
4. **Follow-up:** Open a Post-Incident Review (PIR) ticket in Jira within 24 hours if downtime exceeded 5 minutes.

---

## 6. Escalation Contacts
* **Primary On-Call (DBA):** PagerDuty Policy `Data-Platform-Primary`
* **Secondary On-Call (SRE):** PagerDuty Policy `Core-Infra-SRE`
* **Engineering Manager:** Elena Rostova (`@erostova` on Slack)