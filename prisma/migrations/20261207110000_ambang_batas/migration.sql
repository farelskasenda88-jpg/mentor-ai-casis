-- Ambang batas per subtes (mis. SKD: TWK 65, TIU 80, TKP 156) untuk keterangan lulus/tidak lulus.
ALTER TABLE "Assessment" ADD COLUMN "thresholds" JSONB NOT NULL DEFAULT '[]';
