CREATE TABLE "blocks" (
	"id" serial PRIMARY KEY NOT NULL,
	"author_id" integer NOT NULL,
	"blocked_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" serial PRIMARY KEY NOT NULL,
	"offer_id" integer NOT NULL,
	"conversation_id" integer NOT NULL,
	"passenger_id" integer NOT NULL,
	"driver_id" integer NOT NULL,
	"seats_requested" integer DEFAULT 1 NOT NULL,
	"meeting_spot_id" text DEFAULT '' NOT NULL,
	"meeting_spot_label" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"cancellation_kind" text,
	"boarding_status" text DEFAULT 'waiting' NOT NULL,
	"decline_reason" text,
	"counter_proposed_spot" text,
	"estimated_detour_minutes" integer,
	"reviewed_by_passenger" boolean DEFAULT false NOT NULL,
	"reviewed_by_driver" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" serial PRIMARY KEY NOT NULL,
	"offer_id" integer NOT NULL,
	"initiator_id" integer NOT NULL,
	"last_read_by_initiator_at" timestamp with time zone,
	"last_read_by_driver_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "corridor_alerts" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"origin" text NOT NULL,
	"destination" text NOT NULL,
	"campus" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "driver_ledger_entries" (
	"id" serial PRIMARY KEY NOT NULL,
	"driver_id" integer NOT NULL,
	"offer_id" integer NOT NULL,
	"corridor" text NOT NULL,
	"departure_iso" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"distance_km" double precision NOT NULL,
	"seats_offered" integer NOT NULL,
	"onboard_passengers" integer NOT NULL,
	"actual_occupants" integer NOT NULL,
	"powertrain" text DEFAULT 'gas' NOT NULL,
	"cost_share_mode" text DEFAULT 'saaq_split' NOT NULL,
	"estimated_operating_cost_cad" double precision NOT NULL,
	"suggested_per_passenger_cad" double precision NOT NULL,
	"saaq_ceiling_per_passenger_cad" double precision NOT NULL,
	"co2_saved_kg" double precision NOT NULL,
	"settled_off_app" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "driver_mutation_receipts" (
	"id" serial PRIMARY KEY NOT NULL,
	"client_mutation_id" text NOT NULL,
	"driver_id" integer NOT NULL,
	"offer_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "driver_mutation_receipts_client_mutation_id_unique" UNIQUE("client_mutation_id")
);
--> statement-breakpoint
CREATE TABLE "driver_reviews" (
	"id" serial PRIMARY KEY NOT NULL,
	"booking_id" integer NOT NULL,
	"driver_id" integer NOT NULL,
	"reviewer_id" integer NOT NULL,
	"reviewer_name" text NOT NULL,
	"reviewer_school" text DEFAULT 'Campus' NOT NULL,
	"rating" integer NOT NULL,
	"comment" text DEFAULT '' NOT NULL,
	"corridor" text DEFAULT '' NOT NULL,
	"driver_reply" text,
	"driver_replied_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "favorites" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"offer_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"conversation_id" integer NOT NULL,
	"sender_id" integer NOT NULL,
	"body" text NOT NULL,
	"message_type" text DEFAULT 'text' NOT NULL,
	"system_meta" jsonb,
	"email_notified" boolean DEFAULT false NOT NULL,
	"read_at" timestamp with time zone,
	"edited_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nurturing_leads" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"first_name" text DEFAULT '' NOT NULL,
	"school_name" text DEFAULT '' NOT NULL,
	"commute_role" text DEFAULT 'both' NOT NULL,
	"locale" text DEFAULT 'fr' NOT NULL,
	"sequence_step" integer DEFAULT 1 NOT NULL,
	"unsubscribed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "nurturing_leads_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "offer_waitlist" (
	"id" serial PRIMARY KEY NOT NULL,
	"offer_id" integer NOT NULL,
	"passenger_id" integer NOT NULL,
	"seats_requested" integer DEFAULT 1 NOT NULL,
	"meeting_spot_label" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "offers" (
	"id" serial PRIMARY KEY NOT NULL,
	"author_id" integer NOT NULL,
	"departure" text NOT NULL,
	"destination" text NOT NULL,
	"departure_lat" double precision,
	"departure_lng" double precision,
	"destination_lat" double precision,
	"destination_lng" double precision,
	"departure_time" timestamp with time zone NOT NULL,
	"seats" integer NOT NULL,
	"initial_seats" integer DEFAULT 3 NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"vehicle_model" text DEFAULT '' NOT NULL,
	"vehicle_color" text DEFAULT '' NOT NULL,
	"photo_url" text,
	"ride_preferences" text DEFAULT '' NOT NULL,
	"recurrence_days" text DEFAULT '' NOT NULL,
	"return_offer_id" integer,
	"series_id" text,
	"estimated_km" double precision,
	"approval_mode" text DEFAULT 'manual' NOT NULL,
	"cost_share_mode" text DEFAULT 'free' NOT NULL,
	"wait_window_minutes" integer DEFAULT 5 NOT NULL,
	"max_detour_minutes" integer DEFAULT 5 NOT NULL,
	"campus_only" boolean DEFAULT false NOT NULL,
	"max_back_seat_two" boolean DEFAULT false NOT NULL,
	"approved_meeting_spots" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"trip_phase" text DEFAULT 'scheduled' NOT NULL,
	"delay_minutes" integer DEFAULT 0 NOT NULL,
	"driver_arrived_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"paused_at" timestamp with time zone,
	"status" text DEFAULT 'open' NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "passenger_reviews" (
	"id" serial PRIMARY KEY NOT NULL,
	"booking_id" integer NOT NULL,
	"driver_id" integer NOT NULL,
	"passenger_id" integer NOT NULL,
	"rating" integer NOT NULL,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"comment" text DEFAULT '' NOT NULL,
	"corridor" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "regular_riders" (
	"id" serial PRIMARY KEY NOT NULL,
	"driver_id" integer NOT NULL,
	"passenger_id" integer NOT NULL,
	"rides_together" integer DEFAULT 1 NOT NULL,
	"auto_accept" boolean DEFAULT false NOT NULL,
	"last_ride_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"author_id" integer NOT NULL,
	"target_type" text NOT NULL,
	"target_id" integer NOT NULL,
	"reason" text NOT NULL,
	"details" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ride_templates" (
	"id" serial PRIMARY KEY NOT NULL,
	"owner_id" integer NOT NULL,
	"name" text NOT NULL,
	"departure" text NOT NULL,
	"destination" text NOT NULL,
	"departure_lat" double precision,
	"departure_lng" double precision,
	"destination_lat" double precision,
	"destination_lng" double precision,
	"default_time" text DEFAULT '08:00' NOT NULL,
	"seats" integer DEFAULT 3 NOT NULL,
	"create_return_trip" boolean DEFAULT false NOT NULL,
	"return_time" text,
	"approval_mode" text DEFAULT 'manual' NOT NULL,
	"cost_share_mode" text DEFAULT 'free' NOT NULL,
	"wait_window_minutes" integer DEFAULT 5 NOT NULL,
	"max_detour_minutes" integer DEFAULT 5 NOT NULL,
	"campus_only" boolean DEFAULT false NOT NULL,
	"max_back_seat_two" boolean DEFAULT false NOT NULL,
	"approved_meeting_spots" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ride_preferences" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "schools" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email_domains" text NOT NULL,
	"campus_location" text NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"google_place_id" text,
	"verified_by_google" boolean DEFAULT false NOT NULL,
	"institution_type" text DEFAULT 'university' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"school_email" text NOT NULL,
	"first_name" text NOT NULL,
	"school_id" integer,
	"role" text DEFAULT 'student' NOT NULL,
	"auth_provider" text DEFAULT 'email' NOT NULL,
	"avatar_url" text,
	"commute_role" text DEFAULT 'both' NOT NULL,
	"nurturing_opt_in" boolean DEFAULT true NOT NULL,
	"show_school_on_profile" boolean DEFAULT true NOT NULL,
	"allow_direct_messages" boolean DEFAULT true NOT NULL,
	"same_school_only" boolean DEFAULT false NOT NULL,
	"hide_avatar_publicly" boolean DEFAULT false NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"vehicle_model" text DEFAULT '' NOT NULL,
	"vehicle_color" text DEFAULT '' NOT NULL,
	"vehicle_body_type" text DEFAULT 'sedan' NOT NULL,
	"vehicle_powertrain" text DEFAULT 'gas' NOT NULL,
	"fuel_l_per_100km" double precision DEFAULT 8.2 NOT NULL,
	"winter_tires_equipped" boolean DEFAULT false NOT NULL,
	"trunk_capacity" text DEFAULT 'medium' NOT NULL,
	"license_plate" text DEFAULT '' NOT NULL,
	"reveal_full_plate_at_pickup" boolean DEFAULT false NOT NULL,
	"driver_attestation_accepted_at" timestamp with time zone,
	"favorite_corridors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"default_seats" integer DEFAULT 3 NOT NULL,
	"preferred_amenities" text DEFAULT '' NOT NULL,
	"bio" text DEFAULT '' NOT NULL,
	"verification_code" text,
	"verification_expires_at" timestamp with time zone,
	"verification_attempts" integer DEFAULT 0 NOT NULL,
	"token_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "users_uid_unique" UNIQUE("uid")
);
--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocked_id_users_id_fk" FOREIGN KEY ("blocked_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_passenger_id_users_id_fk" FOREIGN KEY ("passenger_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_driver_id_users_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_initiator_id_users_id_fk" FOREIGN KEY ("initiator_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "corridor_alerts" ADD CONSTRAINT "corridor_alerts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_ledger_entries" ADD CONSTRAINT "driver_ledger_entries_driver_id_users_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_ledger_entries" ADD CONSTRAINT "driver_ledger_entries_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_mutation_receipts" ADD CONSTRAINT "driver_mutation_receipts_driver_id_users_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_reviews" ADD CONSTRAINT "driver_reviews_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_reviews" ADD CONSTRAINT "driver_reviews_driver_id_users_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "driver_reviews" ADD CONSTRAINT "driver_reviews_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offer_waitlist" ADD CONSTRAINT "offer_waitlist_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offer_waitlist" ADD CONSTRAINT "offer_waitlist_passenger_id_users_id_fk" FOREIGN KEY ("passenger_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passenger_reviews" ADD CONSTRAINT "passenger_reviews_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passenger_reviews" ADD CONSTRAINT "passenger_reviews_driver_id_users_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passenger_reviews" ADD CONSTRAINT "passenger_reviews_passenger_id_users_id_fk" FOREIGN KEY ("passenger_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "regular_riders" ADD CONSTRAINT "regular_riders_driver_id_users_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "regular_riders" ADD CONSTRAINT "regular_riders_passenger_id_users_id_fk" FOREIGN KEY ("passenger_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ride_templates" ADD CONSTRAINT "ride_templates_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "blocks_author_blocked_idx" ON "blocks" USING btree ("author_id","blocked_id");--> statement-breakpoint
CREATE INDEX "blocks_blocked_idx" ON "blocks" USING btree ("blocked_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_active_offer_passenger_idx" ON "bookings" USING btree ("offer_id","passenger_id") WHERE "bookings"."status" IN ('pending', 'accepted');--> statement-breakpoint
CREATE INDEX "bookings_offer_status_idx" ON "bookings" USING btree ("offer_id","status");--> statement-breakpoint
CREATE INDEX "bookings_passenger_idx" ON "bookings" USING btree ("passenger_id");--> statement-breakpoint
CREATE INDEX "bookings_driver_status_idx" ON "bookings" USING btree ("driver_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "conversations_offer_initiator_idx" ON "conversations" USING btree ("offer_id","initiator_id");--> statement-breakpoint
CREATE INDEX "conversations_initiator_idx" ON "conversations" USING btree ("initiator_id");--> statement-breakpoint
CREATE INDEX "corridor_alerts_user_idx" ON "corridor_alerts" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "driver_ledger_offer_unique_idx" ON "driver_ledger_entries" USING btree ("offer_id");--> statement-breakpoint
CREATE INDEX "driver_ledger_driver_completed_idx" ON "driver_ledger_entries" USING btree ("driver_id","completed_at");--> statement-breakpoint
CREATE INDEX "driver_mutation_receipts_driver_idx" ON "driver_mutation_receipts" USING btree ("driver_id");--> statement-breakpoint
CREATE UNIQUE INDEX "driver_reviews_booking_reviewer_idx" ON "driver_reviews" USING btree ("booking_id","reviewer_id");--> statement-breakpoint
CREATE INDEX "driver_reviews_driver_idx" ON "driver_reviews" USING btree ("driver_id");--> statement-breakpoint
CREATE UNIQUE INDEX "favorites_user_offer_idx" ON "favorites" USING btree ("user_id","offer_id");--> statement-breakpoint
CREATE INDEX "messages_conversation_sent_idx" ON "messages" USING btree ("conversation_id","sent_at");--> statement-breakpoint
CREATE UNIQUE INDEX "offer_waitlist_offer_passenger_idx" ON "offer_waitlist" USING btree ("offer_id","passenger_id");--> statement-breakpoint
CREATE INDEX "offer_waitlist_offer_status_idx" ON "offer_waitlist" USING btree ("offer_id","status");--> statement-breakpoint
CREATE INDEX "offers_status_departure_idx" ON "offers" USING btree ("status","departure_time");--> statement-breakpoint
CREATE INDEX "offers_author_idx" ON "offers" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "offers_series_idx" ON "offers" USING btree ("series_id");--> statement-breakpoint
CREATE UNIQUE INDEX "passenger_reviews_booking_driver_idx" ON "passenger_reviews" USING btree ("booking_id","driver_id");--> statement-breakpoint
CREATE INDEX "passenger_reviews_passenger_idx" ON "passenger_reviews" USING btree ("passenger_id");--> statement-breakpoint
CREATE UNIQUE INDEX "regular_riders_driver_passenger_idx" ON "regular_riders" USING btree ("driver_id","passenger_id");--> statement-breakpoint
CREATE INDEX "reports_status_created_idx" ON "reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "ride_templates_owner_idx" ON "ride_templates" USING btree ("owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "schools_google_place_id_idx" ON "schools" USING btree ("google_place_id") WHERE "schools"."google_place_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "users_school_email_idx" ON "users" USING btree ("school_email");--> statement-breakpoint
CREATE INDEX "users_school_id_idx" ON "users" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "users_deleted_at_idx" ON "users" USING btree ("deleted_at");