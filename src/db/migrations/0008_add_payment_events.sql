CREATE TABLE "payment_events" (
	"event_id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"object_id" text,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone
);
