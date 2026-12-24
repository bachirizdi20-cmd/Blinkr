CREATE TABLE `social_lists` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ownerId` int NOT NULL,
  `listKey` varchar(100) NOT NULL,
  `name` varchar(100) NOT NULL,
  `description` varchar(500) NOT NULL DEFAULT '',
  `itemsJson` longtext NOT NULL,
  `visibility` enum('public','private') NOT NULL DEFAULT 'public',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE now(),
  CONSTRAINT `social_lists_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `social_lists_owner_list_idx` ON `social_lists` (`ownerId`,`listKey`);
--> statement-breakpoint
CREATE INDEX `social_lists_owner_updated_idx` ON `social_lists` (`ownerId`,`updatedAt`);
--> statement-breakpoint
CREATE TABLE `social_list_likes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `listId` int NOT NULL,
  `userId` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `social_list_likes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `social_list_likes_list_user_idx` ON `social_list_likes` (`listId`,`userId`);
--> statement-breakpoint
CREATE TABLE `social_list_comments` (
  `id` int NOT NULL AUTO_INCREMENT,
  `listId` int NOT NULL,
  `userId` int NOT NULL,
  `text` text NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `social_list_comments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `social_list_saves` (
  `id` int NOT NULL AUTO_INCREMENT,
  `listId` int NOT NULL,
  `userId` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `social_list_saves_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `social_list_saves_list_user_idx` ON `social_list_saves` (`listId`,`userId`);
