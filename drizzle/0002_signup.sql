ALTER TABLE "organisations" DROP CONSTRAINT "organisations_name_unique";--> statement-breakpoint
ALTER TABLE "user" DROP CONSTRAINT "client_users_have_an_org";--> statement-breakpoint
ALTER TABLE "user" DROP CONSTRAINT "only_staff_are_admins";--> statement-breakpoint
ALTER TABLE "access_links" ALTER COLUMN "role" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "role" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "declined_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "joining_as" "org_kind";--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "onboarded_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "one_checked_profile_per_name" ON "organisations" USING btree (lower("name")) WHERE "organisations"."checked_at" is not null;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "client_users_have_an_org" CHECK (case when "user"."role" is null then "user"."org_id" is null else ("user"."role" = 'prudent') = ("user"."org_id" is null) end);--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "only_staff_are_admins" CHECK (not "user"."is_admin" or "user"."role" is not distinct from 'prudent');--> statement-breakpoint
-- Everyone and every business already here was set up by Prudent.
UPDATE "organisations" SET "checked_at" = "created_at";--> statement-breakpoint
UPDATE "user" SET "onboarded_at" = "created_at";
