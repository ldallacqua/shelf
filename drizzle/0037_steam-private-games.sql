CREATE TABLE `steam_private_apps` (
	`user_id` text NOT NULL,
	`app` text NOT NULL,
	`waiting` integer NOT NULL,
	`heard_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `app`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `steam_connect_requests` ADD `private_games` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `steam_connections` ADD `private_games` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `hidden_at` integer;