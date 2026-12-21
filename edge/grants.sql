-- Provision radar_v3 as a fresh LOGIN role without membership or schema ownership first.
GRANT USAGE ON SCHEMA public TO radar_v3;
GRANT SELECT(id) ON users TO radar_v3;
GRANT SELECT(owner,details), UPDATE(details) ON profiles TO radar_v3;
GRANT SELECT ON companies, sources, opportunities, evidence, contacts, activities, followups, reports, radar_control, radar_fit, radar_queue, radar_usage TO radar_v3;
GRANT UPDATE(checked) ON sources TO radar_v3;
GRANT UPDATE(status,listed,seen) ON opportunities TO radar_v3;
GRANT UPDATE(closed) ON followups TO radar_v3;
GRANT INSERT ON activities, followups, opportunities, evidence, contacts, reports, radar_queue, radar_fit, radar_usage TO radar_v3;
GRANT UPDATE ON radar_queue, radar_control, radar_fit, radar_usage TO radar_v3;
GRANT USAGE ON SEQUENCE activities_id_seq,followups_id_seq,opportunities_id_seq,evidence_id_seq,contacts_id_seq,reports_id_seq,radar_queue_id_seq,radar_usage_id_seq TO radar_v3;
GRANT INSERT ON scores TO radar_v3;
GRANT USAGE ON SEQUENCE scores_id_seq TO radar_v3;
GRANT SELECT,INSERT,UPDATE ON radar_tenders TO radar_v3;
