ALTER TYPE "public"."alert_kind" ADD VALUE 'repayment_overdue' BEFORE 'manual';--> statement-breakpoint
ALTER TABLE "alerts" ADD COLUMN "investor_id" uuid;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_investor_id_organisations_id_fk" FOREIGN KEY ("investor_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action;