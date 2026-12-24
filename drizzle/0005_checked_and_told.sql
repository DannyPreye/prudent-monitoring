ALTER TABLE "alerts" ADD COLUMN "told_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "checked_by" text;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "check_note" text;--> statement-breakpoint
ALTER TABLE "recommendations" ADD COLUMN "told_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organisations" ADD CONSTRAINT "organisations_checked_by_user_id_fk" FOREIGN KEY ("checked_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Risks and advice from before this change were already shown in the app, so nobody is emailed about them now.
UPDATE "alerts" SET "told_at" = "raised_at";--> statement-breakpoint
UPDATE "recommendations" SET "told_at" = "created_at";
