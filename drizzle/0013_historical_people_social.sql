CREATE TABLE `historical_people_favorites` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `personSlug` varchar(120) NOT NULL,
  `personName` varchar(255) NOT NULL,
  `imageUrl` text,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `historical_people_favorites_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `historical_people_favorites_user_person_idx` ON `historical_people_favorites` (`userId`, `personSlug`);
--> statement-breakpoint
CREATE INDEX `historical_people_favorites_person_created_idx` ON `historical_people_favorites` (`personSlug`, `createdAt`);
--> statement-breakpoint
CREATE TABLE `historical_opinions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `personSlug` varchar(120) NOT NULL,
  `personName` varchar(255) NOT NULL,
  `text` longtext NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `historical_opinions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `historical_opinions_person_created_idx` ON `historical_opinions` (`personSlug`, `createdAt`);
--> statement-breakpoint
CREATE INDEX `historical_opinions_user_created_idx` ON `historical_opinions` (`userId`, `createdAt`);
