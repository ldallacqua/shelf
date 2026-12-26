CREATE TABLE `steam_connect_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`secret_hash` text NOT NULL,
	`computer` text NOT NULL,
	`user_id` text,
	`allowed` integer,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `steam_connect_requests_code_unique` ON `steam_connect_requests` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `steam_connect_requests_secretHash_unique` ON `steam_connect_requests` (`secret_hash`);--> statement-breakpoint
CREATE INDEX `steam_connect_requests_user` ON `steam_connect_requests` (`user_id`);--> statement-breakpoint
CREATE INDEX `steam_connect_requests_expires` ON `steam_connect_requests` (`expires_at`);--> statement-breakpoint
CREATE TABLE `steam_connections` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`computer` text NOT NULL,
	`key_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	`last_used_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `steam_connections_keyHash_unique` ON `steam_connections` (`key_hash`);--> statement-breakpoint
CREATE INDEX `steam_connections_user` ON `steam_connections` (`user_id`);