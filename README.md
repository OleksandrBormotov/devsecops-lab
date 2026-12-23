# Shipping a security portfolio safely

Work in PowerShell from this lab directory. This is a separate Git repository with a tiny synthetic website. The real CloudScope and Network Analyser services stay private. The first exercise reproduces the release failure where the demo worked but visitors could not find it.

## 1 · Define the change and reproduce a failure

**Issue:** A visitor must be able to reach both demos and open a sample investigation from the homepage. A release must fail when a demo or required link is missing, or a local database is included.

Draw the boundary on paper. A contributor controls a branch. A CI runner executes that branch. A release runner can write public files. A browser can read anything we ship. Mark where a malicious file, missing link or stolen credential could cross each boundary. Your first controls are review, isolated CI, a public-file allowlist and short-lived identity.

Run these commands from the lab, never from the parent workspace.

~~~powershell
git status --short
node --test check.test.mjs
node check.mjs site
node check.mjs ../s3-site
~~~

Expect four passing tests and two PASS messages. The final command reads the real website without writing to it. The checks look for local homepage references, four expected routes and common private files. They cannot tell whether a graph renders, a hash opens a dialog or a report contains customer data.

Create a local baseline. If you need a Git identity, set your chosen name and GitHub-provided no-reply address with repository-local git config first.

~~~powershell
git add .github .gitignore README.md aws check.mjs check.test.mjs site
git diff --cached --stat
git diff --cached
git commit -m "Start portfolio release lab with synthetic fixtures"
git switch -c practice/demo-links
~~~

Break the link in the fixture only. Predict which test will fail before running it.

~~~powershell
$p = 'site/index.html'
(Get-Content $p -Raw).Replace('tracepoint/index.html#scan','tracepoint/index.html#missing') | Set-Content -NoNewline $p
git diff
node check.mjs site
$LASTEXITCODE
~~~

A nonzero exit is the signal CI uses to block a merge. Repair the fragment, then give the link a more descriptive label so you have a real change to review.

~~~powershell
(Get-Content $p -Raw).Replace('#missing','#scan').Replace('Investigate a sample alert','Inspect 20 sample flow records') | Set-Content -NoNewline $p
node check.mjs site
node --test check.test.mjs
git add site/index.html
git diff --cached
git commit -m "Clarify the Network Analyser investigation link"
~~~

**Checkpoint:** Explain why checking only that the HTML file exists would miss this bug. Add a fifth automated test that changes the fragment in a temporary copy and expects a missing-project-link error. Use the existing negative tests as examples.

## 2 · Make review enforceable

Create an empty GitHub repository for the lab only. Public lab files can use free public-repository protections. Keep the actual service repositories private. Check your plan before relying on private-repository enforcement. Never push the parent directory.

~~~powershell
git remote add origin https://github.com/OWNER/REPO.git
git push -u origin main
git push -u origin practice/demo-links
~~~

Replace OWNER and REPO first. Make main the default. Open a pull request from the practice branch. Include the issue, failure you reproduced, proof of repair and rollback plan. Open Actions and inspect the actual job names and logs. Fix failures before continuing.

In Settings → Rules → Rulesets create an **Active** branch ruleset targeting main.

- Require pull requests. If working alone, allow zero required approvals and keep mandatory checks. With a second reviewer, require one independent approval, dismiss stale approvals and require approval of the latest reviewable push. Authors cannot approve their own changes.
- Require conversation resolution. Require **portfolio-check** and **security-check** from GitHub Actions after their first run. Keep branches up to date or use a merge queue where available. The included workflow also handles merge groups.
- Block force pushes and deletion. Leave routine bypasses empty. With a team, assign real owners to workflows, IAM and deployment code in .github/CODEOWNERS and require their review. Ownership without enforcement is advisory.
- Under Actions settings use read-only defaults, limit approved actions and require full commit pins where supported. Review Dependabot updates, including changes to nested dependencies. Keep privileged runners away from untrusted PRs.

**Prove enforcement:** On the practice PR commit the broken fragment temporarily. Observe a red portfolio-check and disabled merge. Repair on the same branch, push again and see green checks. Squash merge once review requirements are satisfied. Never make this experiment on production main.

[Rulesets and plans](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets) · [Workflow hardening](https://docs.github.com/en/actions/reference/security/secure-use)

## 3 · Understand scanner coverage

Read .github/workflows/ci.yml. Two independent jobs run with contents read and no cloud identity. Trivy scans files for high and critical known vulnerabilities, secrets and misconfigurations. A clean run on the tiny fixture has limited meaning. Inspect the detected targets, database freshness and skipped files. Treat scanner errors as errors. Review a finding for reachability, evidence, owner and remediation. Any exception should identify the exact finding, rationale, compensating control, reviewer and expiry.

Practice on a lab branch by adding an intentionally unencrypted sample Terraform resource in a test-only directory. Never apply it. Check which rule actually fires, repair the configuration and compare results. Do not use real keys for scanner testing. Validate detection coverage separately from severity thresholds.

For the real repos add these jobs incrementally. Each job should first run on the baseline and then fail on a reviewed regression fixture.

| Repository | Correctness first | Security checks to add |
|---|---|---|
| Portfolio | Clean npm installs in root and demo-src, compile site.ts, build Next, package in an empty workspace, run the route test and all three browser specs | Secret scanning, dependency review, JS/TS static analysis, Terraform scanning, exact artifact manifest |
| CloudScope | make validate, make test, make backend-test, make rust-test, make rust-lint and apps/web typecheck plus build in a prepared Linux environment | Python/TS static analysis, locked Python/npm/Cargo dependency audits, final image scan, tenant separation, role authorization, redaction and scanner job isolation tests |
| Network Analyser | Python 3.12 virtual environment with requirements.txt, python -m unittest -v test_pipeline, synthetic replay browser tests | Python static analysis, dependency and image scans, malformed records, duplicate delivery, account boundaries, log redaction and collector read-only scope |

The real browser tests specify Edge. Provision that browser on the CI runner or deliberately configure Playwright Chromium and retest. Keep live collector jobs separate. Scanning a product's code and running the product's cloud scanners are different jobs with different permissions.

**Exercise:** Write one CloudScope test asserting that a second tenant cannot read a synthetic finding. For Network Analyser, ingest the same synthetic input twice and show the event count is unchanged. For the site, verify the sample alert shows 20 records. Never include real tenant IDs or logs in fixtures.

[Trivy action](https://github.com/aquasecurity/trivy-action) · [GitHub Actions updates](https://docs.github.com/en/code-security/dependabot/working-with-dependabot/keeping-your-actions-up-to-date-with-dependabot)

## 4 · Prove AWS identity without deployment permissions

Use a sandbox AWS account you control. This step changes IAM when you perform it. First protect main and inspect the identity workflow. There is no checkout in the identity job. Only that job requests an OIDC token.

1. In IAM check for an existing provider for https://token.actions.githubusercontent.com. Use the existing provider if appropriate. Otherwise create the GitHub OIDC provider with audience sts.amazonaws.com.
2. Inspect aws/trust.example.json. Substitute the AWS account ID in the provider ARN. Match the exact repository subject format. For immutable subjects use repo:OWNER@OWNER_ID/REPO@REPO_ID:ref:refs/heads/main. Legacy subjects use repo:OWNER/REPO:ref:refs/heads/main. Verify the repository settings and numeric IDs via GitHub repository metadata. Do not permit both blindly or widen to a wildcard.
3. Create a dedicated lab role with this trust policy and **no attached permissions policies**. Do not reuse a scanner role. Add GitHub Actions repository variables LAB_ROLE_ARN and LAB_ACCOUNT_ID. Do not create AWS access keys.
4. Manually run AWS identity exercise on main. GitHub issues a job token. The action exchanges it with STS for a 15-minute session. Check the assumed-role ARN and match lab-RUN_ID to the AssumeRoleWithWebIdentity event in CloudTrail. Do not log tokens.
5. Run from the feature branch. Expect a skipped job because of the workflow condition. A skip proves the GitHub guard only. To test IAM denial independently, use an isolated sandbox role with a deliberately mismatched exact subject and confirm STS rejects it. Restore the correct exact condition. Never loosen a production trust policy to debug.
6. When finished remove the lab role and variables. Leave shared identity providers intact.

Trust determines **who may assume the role**. Permission policies control **what the session may do**. GetCallerIdentity needs no permissions and proves identity only. The role trust is branch-scoped, so any suitably permissioned workflow on main could request it. This is why review of workflow changes matters.

[GitHub AWS OIDC](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws) · [Subject formats](https://docs.github.com/en/actions/reference/security/oidc) · [IAM federation](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_create_for-idp_oidc.html) · [STS identity](https://docs.aws.amazon.com/STS/latest/APIReference/API_GetCallerIdentity.html)

## 5 · Promote, verify and recover

Design this step before granting any S3 write access. The included identity workflow cannot publish.

- Build only from reviewed main in a fresh unprivileged job. Export only approved files. Validate every filename and reference, review sample provenance, generate an SBOM and record the commit, artifact digest and test results. Keep the immutable artifact for rollback. Do not give builds cloud credentials.
- Deploy that same verified artifact to staging. Use a separate job and staging role. Skip repository scripts in credentialed jobs. Limit writes to the designated bucket and release prefix. Keep IAM changes, bucket policy changes, ACLs, unrelated buckets and deletion outside the deploy role. If listing is needed, restrict it to the release prefix.
- For production use a separate role and GitHub environment with main-only deployment branches and an independent reviewer where supported. An environment changes the OIDC subject suffix to :environment:production. Replace the branch suffix and enforce branch restrictions in GitHub. If those controls are unavailable, keep production promotion manual and separately authorized.
- Serialize deployments. Upload versioned assets before entry pages, homepage last. Avoid sync --delete. Test the deployed homepage, CSS, image, résumé, both demo entry pages and deep links through the actual browser. Compare served artifacts to the release manifest. A 200 response alone missed the old homepage incident.
- Track deployment ID, errors, unexpected AWS role assumptions and spend. For rollback, redeploy the last verified artifact with its matching assets. Measure recovery time, document the cause and add a regression test. Rehearse first in staging.
- For the private services promote the same scanned container digest between environments. Test migrations against disposable data and verify backups before production. A code rollback may not undo a schema change.

**Capstone:** Demonstrate a blocked bad PR, passing repair, short-lived AWS identity, a staging release and rollback. Save sanitized evidence for each. Document remaining limitations and assign each a next action.

[Environment controls and plan limits](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)

