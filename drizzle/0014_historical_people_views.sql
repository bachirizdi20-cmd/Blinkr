CREATE TABLE `historical_people_views` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `personSlug` varchar(120) NOT NULL,
  `personName` varchar(255) NOT NULL,
  `viewDate` varchar(10) NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `historical_people_views_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `historical_people_views_user_person_day_idx` ON `historical_people_views` (`userId`, `personSlug`, `viewDate`);
--> statement-breakpoint
CREATE INDEX `historical_people_views_person_created_idx` ON `historical_people_views` (`personSlug`, `createdAt`);