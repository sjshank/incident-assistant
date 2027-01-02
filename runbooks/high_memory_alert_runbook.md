# Runbook: High Memory Utilization (`HOST_MEM_HIGH`)

| Metadata | Details |
| :--- | :--- |
| **Service** | `aether-ledger-api` (Core Payment Processing Nodes) |
| **Environment** | Production (`us-east-1`) |
| **Severity** | SEV-2 (High) — Escalates to SEV-1 if OOM kills occur |
| **Owner** | Core Infrastructure & SRE Team (`#ops-core-infra`) |
| **Alert Name** | `NodeMemoryUtilizationHigh` (> 90% for 5m) |
| **Last Updated** | 2027-01-02 |

## 1. Overview & Symptoms

This runbook addresses alerts triggered when available memory on a production application host (e.g., `app-prod-04.internal.aetherpay.io`) drops below 10% (or utilization exceeds 90%) for more than 5 minutes. Unchecked memory pressure can lead to severe swap thrashing, degraded API latency, and Linux OOM (Out-Of-Memory) killer terminations.

### Common Symptoms

* Prometheus alert `NodeMemoryUtilizationHigh` fires for one or more `app-prod-*` hosts.
* Elevated p99 API latency and sporadic `502 Bad Gateway` or `504 Gateway Timeout` responses.
* Sudden process restarts if the Linux OOM killer has already intervened.

## 2. Initial Triage (First 5 Minutes)

1. **Acknowledge the alert** in PagerDuty.
2. **Post in `#ops-core-infra`** to note that you are investigating `HOST_MEM_HIGH` on the affected host(s).
3. **Check recent deployments:** Verify in the `#deployments` channel or ArgoCD/GitHub Actions whether a new release of `aether-ledger-api` was rolled out within the last 2 hours.
4. **Verify blast radius:** Check the *Host Overview* Grafana dashboard to see if memory usage is spiking on a single node or across the entire fleet.

## 3. Root Cause Investigation

SSH into the affected host (`ssh sre@app-prod-04.internal.aetherpay.io`) and run the following diagnostic checks:

### A. Check Overall Memory & Swap Usage

```bash
free -h
```

* Pay close attention to the **`available`** column (not just `free`), as Linux uses free RAM for disk buffers/cache (`buff/cache`) that can be reclaimed automatically.
* If `available` is critically low (< 500MB) and `Swap` usage is climbing rapidly, the host is under active memory pressure.

### B. Identify Top Memory-Consuming Processes

List the top 10 processes sorted by Resident Set Size (RSS):

```bash
ps aux --sort=-%mem | head -n 11
```

* Check if `aether-ledger-api` is consuming significantly more than its baseline (~4GB RSS).
* Look for unexpected background jobs (e.g., runaway cron scripts, log shippers like `fluent-bit`, or ad-hoc debugging tools).

### C. Check for OOM Killer Events

Determine if the kernel has already started terminating processes:

```bash
sudo dmesg -T | grep -i -E "oom|killed process|out of memory"
```

### D. Check Memory Growth Trend (Leak vs. Traffic Spike)

Check active request volume on the *API Traffic* Grafana dashboard.
* **Sudden spike matching traffic:** Likely legitimate load or an unthrottled batch job.
* **Steady, linear climb over hours/days independent of traffic:** Strong indicator of a memory leak in the application.

## 4. Remediation Steps

### Scenario 1: Suspected Memory Leak After Recent Deployment

If memory climbed steadily right after a recent release:

1. **Capture a heap profile** (if the service is still responsive) for the engineering team to debug later:
   ```bash
   curl -s http://localhost:6060/debug/pprof/heap > /tmp/ledger-heap-$(date +%s).pprof
   ```
2. **Roll back the deployment** using the CI/CD pipeline to the last known good version.
3. Monitor memory utilization on Grafana to confirm it stabilizes at baseline.

### Scenario 2: Single Node Exhaustion (Drain & Restart)

If only one host is affected and approaching OOM:

1. **Drain traffic** from the host via the load balancer (or mark it unhealthy):
   ```bash
   sudo touch /var/run/aether-ledger/drain
   ```
   Wait 30 seconds for in-flight requests to complete.
2. **Restart the service** to reclaim memory:
   ```bash
   sudo systemctl restart aether-ledger-api
   ```
3. **Verify health** locally before re-enabling traffic:
   ```bash
   curl -f http://localhost:8080/healthz
   ```
4. **Re-enable traffic** by removing the drain file:
   ```bash
   sudo rm /var/run/aether-ledger/drain
   ```

### Scenario 3: Fleet-Wide Traffic Spike

If memory is high across all nodes due to legitimate traffic growth:

1. **Scale out** the Auto Scaling Group (ASG) by +2 instances via AWS Console or Terraform.
2. Enable rate-limiting on non-critical endpoints if latency is impacting checkout flows.

### Scenario 4: Runaway Auxiliary Process

If a non-critical daemon (e.g., `fluent-bit` or a stuck backup script) is consuming excessive memory:

1. Restart or terminate the offending process:
   ```bash
   sudo systemctl restart fluent-bit
   ```
2. Confirm `available` memory immediately recovers via `free -h`.

## 5. Verification & Post-Incident Actions

1. **Confirm Recovery:** Verify `free -h` shows healthy `available` memory (> 25%) and the `NodeMemoryUtilizationHigh` alert resolves in Prometheus/PagerDuty.
2. **Attach Diagnostics:** Upload any captured heap profiles (`/tmp/ledger-heap-*.pprof`) to the incident ticket so developers can investigate the root cause.
3. **Update Stakeholders:** Post an all-clear update in `#ops-core-infra`.
4. **Follow-up:** Create a Jira ticket for the owning team to tune memory limits (`MemoryMax` in systemd) or fix the underlying leak.

## 6. Escalation Contacts

* **Primary On-Call (SRE):** PagerDuty Policy `Core-Infra-SRE`
* **Application On-Call (Ledger):** PagerDuty Policy `Payments-Backend-Primary`
* **Engineering Manager:** Marcus Vance (`@mvance` on Slack)