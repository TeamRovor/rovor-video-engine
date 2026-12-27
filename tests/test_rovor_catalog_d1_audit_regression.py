"""Regression coverage for the private nine-provider catalog/D1 audit.

Run: python3 -m unittest tests.test_rovor_catalog_d1_audit_regression
No network, secrets, inference, or cloud mutations.
"""
import unittest
from tools import verify_rovor_provider_catalog_readback as audit


class CatalogD1AuditRegression(unittest.TestCase):
    def run_audit(self, mode):
        clock = 1797808300000
        before = clock - 1000
        checks = {p: before for p in audit.PROVIDERS}
        calls = []

        def request(site, route, token, method=None, document=None):
            operation = document["operation"]
            calls.append(operation)
            if operation == "status":
                return 200, {
                    "execution_source": "cloud_provider",
                    "providers": [
                        {"provider": p, "last_check": {
                            "provider": p, "status": "catalog_received",
                            "observed_at": checks[p]
                        }} for p in audit.PROVIDERS
                    ]
                }, None
            p = document["provider"]
            observed = clock + audit.PROVIDERS.index(p)
            if mode != "stale":
                checks[p] = observed
            result = {
                "provider": p, "status": "catalog_received",
                "observed_at": observed, "models": []
            }
            if mode != "no_receipt":
                result.update(d1_persisted=True, d1_observed_at=observed)
            return 200, result, None

        report = audit.audit_catalog_persistence(
            "test-service-token-for-unit-tests-only-123456789", request=request, now_ms=clock
        )
        return report, calls

    def test_all_nine_require_exact_fresh_d1_receipts(self):
        report, calls = self.run_audit("valid")
        self.assertEqual(report["state"], "catalog_persistence_verified")
        self.assertEqual(report["catalog_received"], 9)
        self.assertEqual(report["site_d1_receipts"], 9)
        self.assertEqual(report["persisted"], 9)
        self.assertEqual(calls.count("inventory"), 9)
        self.assertEqual(calls.count("status"), 2)
        self.assertFalse(report["inference_verified"])
        self.assertFalse(report["free_billing_verified"])

    def test_catalog_success_without_d1_attestation_is_not_persistence(self):
        report, _ = self.run_audit("no_receipt")
        self.assertEqual(report["catalog_received"], 9)
        self.assertEqual(report["site_d1_receipts"], 0)
        self.assertEqual(report["persisted"], 0)
        self.assertEqual(report["state"], "site_readback_contract_missing")

    def test_stale_readback_cannot_pass_even_with_d1_receipt(self):
        report, _ = self.run_audit("stale")
        self.assertEqual(report["catalog_received"], 9)
        self.assertEqual(report["site_d1_receipts"], 9)
        self.assertEqual(report["persisted"], 0)
        self.assertEqual(report["state"], "catalog_or_persistence_incomplete")


if __name__ == "__main__":
    unittest.main()
