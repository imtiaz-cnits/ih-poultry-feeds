-- --------------------------------------------------------
-- Host:                         127.0.0.1
-- Server version:               8.4.3 - MySQL Community Server - GPL
-- Server OS:                    Win64
-- HeidiSQL Version:             12.8.0.6908
-- --------------------------------------------------------

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET NAMES utf8 */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

-- Dumping structure for table ih_poultry_feeds.users
CREATE TABLE IF NOT EXISTS `users` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `img_url` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mobile` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `password` varchar(1000) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `otp` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `otp_expires_at` timestamp NULL DEFAULT NULL,
  `status` enum('pending','approved') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `role` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'users',
  `permissions` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_email_unique` (`email`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table ih_poultry_feeds.users: ~2 rows (approximately)
REPLACE INTO `users` (`id`, `img_url`, `name`, `email`, `mobile`, `password`, `otp`, `otp_expires_at`, `status`, `role`, `permissions`, `created_at`, `updated_at`) VALUES
	(1, NULL, 'মোঃ শামীম সরদার (ওয়াসিম)', 'admin@ihpoultryfeeds.com', '01787-222594', '$2b$10$KE2Ute1ZdZJHHE5Ql9.cFuzFvt4vkVabULUAXc7lMAAxUlSrlUU.C', '000000', NULL, 'approved', 'admin', '{"dashboard":true,"sales-portal":true,"purchases":true,"poultry":true,"stock_eggs":true,"stock_feed":true,"feed_egg_exchange":true,"vehicles":true,"daily_collection":true,"suppliers":true,"customers":true,"memo":true,"medications":true,"expenses":true,"reports":true,"reports_income_expense":true,"reports_sales":true,"reports_ledger":true,"settings":true,"settings_users":true,"settings_profile":true,"settings_logs":true}', '2026-12-12 05:01:48', '2026-12-12 05:01:48'),
	(2, NULL, 'CodeNext IT', 'dev@ihpoultryfeeds.com', '01721-790088', '$2b$10$KE2Ute1ZdZJHHE5Ql9.cFuzFvt4vkVabULUAXc7lMAAxUlSrlUU.C', '000000', NULL, 'approved', 'super_admin', '{"dashboard":true,"sales-portal":true,"purchases":true,"poultry":true,"stock_eggs":true,"stock_feed":true,"feed_egg_exchange":true,"vehicles":true,"daily_collection":true,"suppliers":true,"customers":true,"memo":true,"medications":true,"expenses":true,"reports":true,"reports_income_expense":true,"reports_sales":true,"reports_ledger":true,"settings":true,"settings_users":true,"settings_profile":true,"settings_logs":true}', '2026-12-12 05:01:48', '2026-12-12 05:01:48');

/*!40103 SET TIME_ZONE=IFNULL(@OLD_TIME_ZONE, 'system') */;
/*!40101 SET SQL_MODE=IFNULL(@OLD_SQL_MODE, '') */;
/*!40014 SET FOREIGN_KEY_CHECKS=IFNULL(@OLD_FOREIGN_KEY_CHECKS, 1) */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40111 SET SQL_NOTES=IFNULL(@OLD_SQL_NOTES, 1) */;
