ALTER TABLE "recommendations" ADD COLUMN "investor_id" uuid;--> statement-breakpoint
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_investor_id_organisations_id_fk" FOREIGN KEY ("investor_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Advice already given to an investor belongs to that investor too.
UPDATE "recommendations" r SET "investor_id" = o."id" FROM "organisations" o WHERE o."kind" = 'investor' AND o."name" = r."owner";
