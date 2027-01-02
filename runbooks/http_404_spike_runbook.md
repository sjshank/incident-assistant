# Runbook: Elevated HTTP 404 Not Found Rate (`HTTP_404_SPIKE`)

| Metadata | Details |
| :--- | :--- |
| **Service** | `aether-web-edge` (Edge Ingress / CDN & Web Frontend) |
| **Environment** | Production (`us-east-1` / Global Edge) |
| **Severity** | SEV-3 (Moderate) — Escalates to SEV-2 if affecting core checkout/API routes |
| **Owner** | Edge & Web Platform Team (`#ops-web-edge`) |
| **Alert Name** | `Http404RateHigh` (> 5% of total 2xx/4xx requests for 5m) |
| **Last Updated** | 2027-01-02 |

## 1. Overview & Symptoms

This runbook addresses alerts triggered when the rate of HTTP `404 Not Found` responses served by the edge load balancer or CDN exceeds normal baseline thresholds. While a low background rate of 404s is normal (typos, web crawlers), a sudden spike usually indicates a broken deployment, a misconfigured routing rule, a broken external marketing link, or an aggressive vulnerability scanner.

### Common Symptoms
* Prometheus alert `Http404RateHigh` fires for `aether-web-edge` or `api.aetherpay.io`.
* Users report broken pages, missing images/CSS, or blank screens after clicking a link.
* Edge access logs show a surge in `status=404` responses.

## 2. Initial Triage (First 5 Minutes)

1. **Acknowledge the alert** in PagerDuty.
2. **Post in `#ops-web-edge`** to notify the team that you are investigating `HTTP_404_SPIKE`.
3. **Check recent deployments:** Verify in `#deployments` whether a frontend bundle, CDN configuration, or Ingress/API Gateway routing change was deployed in the last 60 minutes.
4. **Determine impact:** Check the *Edge HTTP Status Codes* Grafana dashboard to see if 404s are isolated to a specific path (e.g., `/assets/*`, `/v2/checkout`, or `/wp-login.php`) and whether `200 OK` traffic has dropped correspondingly.

## 3. Root Cause Investigation

### A. Identify Top 404 URIs, Referers, and User-Agents
Query the edge access logs (via Loki/Datadog or directly on an edge Nginx node) to group the failing requests:

```bash
# Example on an Nginx edge host: Top 15 requested paths returning 404
awk '$9 == 404 {print $7}' /var/log/nginx/access.log | sort | uniq -c | sort -rn | head -n 15

# Check top User-Agents and IPs generating 404s
awk '$9 == 404 {print $1, $12}' /var/log/nginx/access.log | sort | uniq -c | sort -rn | head -n 15
```

### B. Categorize the Spike
Based on the top URIs from Step A, classify the issue:
* **Bot / Vulnerability Scan:** Requests to non-existent paths like `/.env`, `/wp-admin`, `/phpinfo.php`, or random strings from a handful of IPs or generic User-Agents.
* **Broken Frontend / Missing Assets:** Requests to `/static/js/main.<hash>.js` or `/assets/*` failing right after a web release, or Single Page Application (SPA) routes (e.g., `/dashboard/billing`) returning 404 on page refresh.
* **API / Ingress Routing Error:** Requests to valid API endpoints (e.g., `/api/v2/payments`) suddenly returning 404 after an Ingress or gateway change.
* **Broken External Link:** High volume of 404s on a specific marketing URL (e.g., `/promo/winter-2027`) with a `Referer` pointing to an email campaign or social media post.

### C. Verify Origin Directly
Test a failing URL directly against the origin server or S3 bucket to see if the issue is at the CDN/Ingress layer or the origin itself:

```bash
curl -I -H "Host: www.aetherpay.io" https://origin-web-01.internal.aetherpay.io/dashboard/billing
```

## 4. Remediation Steps

### Scenario 1: Broken Frontend Deployment or Missing Assets
1. **Roll back the frontend release** in CI/CD (or point the CDN origin back to the previous S3 release prefix).
2. **Invalidate CDN cache** if stale `index.html` files are referencing deleted asset hashes:
   ```bash
   aws cloudfront create-invalidation --distribution-id E1A2B3C4D5E6F7 --paths "/index.html"
   ```
3. If SPA routes are returning 404 on direct load, verify that the Nginx/CDN fallback rule (`try_files $uri /index.html;` or CloudFront Custom Error Response `404 -> /index.html (200)`) is still intact.

### Scenario 2: API / Ingress Routing Misconfiguration
1. Inspect the recent Ingress or Nginx config diff in Git.
2. Check for accidental path-stripping or regex typos (e.g., missing trailing slash or wrong `rewrite-target`).
3. **Revert the routing PR** and trigger the deployment pipeline, then reload the gateway config.

### Scenario 3: Malicious Scanner or Runaway Bot
1. Confirm legitimate user traffic is unaffected.
2. **Block the offending IPs or User-Agent** at the WAF (AWS WAF / Cloudflare) using a temporary rate-limit or block rule.
3. No application rollback is needed.

### Scenario 4: Broken Marketing / External Link
1. Contact the Marketing or Product team to confirm the intended destination URL.
2. Add a temporary **HTTP 302 (or 301) redirect** at the edge/CDN layer from the broken URL to the correct landing page:
   ```nginx
   location = /promo/winter-2027 {
       return 302 /promotions/winter-sale;
   }
   ```
3. Reload Nginx (`sudo nginx -t && sudo systemctl reload nginx`) and verify the redirect with `curl -I`.

## 5. Verification & Post-Incident Actions

1. **Verify Resolution:** Run `curl -I` against the previously failing URLs to confirm they now return `200 OK` (or `302 Found` for redirects).
2. **Check Dashboards:** Confirm the `Http404RateHigh` alert clears and the 404 percentage returns to baseline (< 1%) on Grafana.
3. **Update Stakeholders:** Post a brief summary and all-clear in `#ops-web-edge`.
4. **Follow-up:** If caused by a deployment, open a ticket to add a post-deploy synthetic smoke test (e.g., checking key routes and asset loads) to the CI/CD pipeline.

## 6. Escalation Contacts

* **Primary On-Call (Edge/Web):** PagerDuty Policy `Web-Edge-Primary`
* **Secondary On-Call (Security/WAF):** PagerDuty Policy `SecOps-OnCall`
* **Engineering Manager:** Priya Nair (`@pnair` on Slack)