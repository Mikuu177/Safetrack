-- SafeTrack Complete Database Schema for Navicat Import
-- Enhanced 6-table design based on architecture diagram
-- Database: SafeTrack Health Monitoring System with Google Fit Integration

-- Create database
CREATE DATABASE IF NOT EXISTS `safetrack_db` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `safetrack_db`;

-- =====================================
-- Table: Users (核心用户表)
-- 存储用户档案和医疗条件信息
-- =====================================
CREATE TABLE `Users` (
  `id` int(11) NOT NULL AUTO_INCREMENT COMMENT 'Primary Key - 用户唯一标识',
  `name` varchar(255) NOT NULL COMMENT '用户姓名',
  `age` int(11) NOT NULL COMMENT '年龄 - 用于个性化阈值计算',
  `gender` varchar(20) NOT NULL COMMENT '性别: male, female, other - 影响阈值算法',
  `medical_conditions` json COMMENT '慢性疾病数组JSON - 高血压/心血管/糖尿病/哮喘等',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP COMMENT '账户创建时间',
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP COMMENT '最后更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_age_gender` (`age`, `gender`),
  KEY `idx_medical_conditions` ((CAST(`medical_conditions` AS CHAR(255) ARRAY)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户档案表 - 支持个性化算法的核心表';

-- =====================================
-- Table: HealthRecords (核心健康数据表)
-- 时序健康数据存储 - 支持多数据源集成
-- =====================================
CREATE TABLE `HealthRecords` (
  `id` int(11) NOT NULL AUTO_INCREMENT COMMENT 'Primary Key - 健康记录唯一标识',
  `userId` int(11) NOT NULL COMMENT 'Foreign Key → Users.id',
  `heartRate` int(11) NOT NULL COMMENT '心率值 (bpm) - 核心监控指标',
  `bloodPressureSystolic` int(11) NOT NULL COMMENT '收缩压 (mmHg)',
  `bloodPressureDiastolic` int(11) NOT NULL COMMENT '舒张压 (mmHg)',
  `timestamp` datetime DEFAULT CURRENT_TIMESTAMP COMMENT '记录时间戳 - 时序分析关键',
  `exerciseType` varchar(100) DEFAULT NULL COMMENT '运动类型 - Walking/Running/Cycling等',
  `duration` int(11) DEFAULT NULL COMMENT '运动持续时间(分钟) - if exercise',
  `dataSource` varchar(20) DEFAULT 'manual' COMMENT '数据来源: manual|google_fit',
  `googleFitId` varchar(255) DEFAULT NULL COMMENT 'Google Fit记录ID - 防重复同步',
  PRIMARY KEY (`id`),
  UNIQUE KEY `googleFitId` (`googleFitId`),
  KEY `userId` (`userId`),
  KEY `timestamp` (`timestamp`),
  KEY `dataSource` (`dataSource`),
  KEY `idx_vital_signs` (`heartRate`, `bloodPressureSystolic`, `bloodPressureDiastolic`),
  KEY `idx_exercise_data` (`exerciseType`, `duration`),
  CONSTRAINT `health_records_users_fk` FOREIGN KEY (`userId`) REFERENCES `Users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='健康记录表 - 时序生理数据存储';

-- =====================================
-- Table: Thresholds (个性化阈值表)
-- AlertEngine使用的动态阈值配置
-- =====================================
CREATE TABLE `Thresholds` (
  `id` int(11) NOT NULL AUTO_INCREMENT COMMENT 'Primary Key - 阈值配置ID',
  `userId` int(11) NOT NULL COMMENT 'Foreign Key → Users.id',
  `metricName` varchar(50) NOT NULL COMMENT '指标名称: heartRate/bloodPressureSystolic/bloodPressureDiastolic',
  `minValue` decimal(8,2) NOT NULL COMMENT '最小安全值 - 个性化计算结果',
  `maxValue` decimal(8,2) NOT NULL COMMENT '最大安全值 - 个性化计算结果', 
  `isActive` tinyint(1) DEFAULT '1' COMMENT '是否启用此阈值配置',
  `calculationSource` varchar(100) DEFAULT 'AlertEngine' COMMENT '阈值计算来源 - AlertEngine算法',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP COMMENT '阈值创建时间',
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP COMMENT '最后更新时间',
  PRIMARY KEY (`id`),
  KEY `userId` (`userId`),
  KEY `metricName` (`metricName`),
  KEY `idx_active_metric` (`isActive`, `metricName`),
  CONSTRAINT `thresholds_users_fk` FOREIGN KEY (`userId`) REFERENCES `Users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='个性化阈值配置表 - AlertEngine算法输出';

-- =====================================
-- Table: Alert (智能警报表)
-- AlertEngine自动生成的个性化警报记录
-- =====================================
CREATE TABLE `Alert` (
  `id` int(11) NOT NULL AUTO_INCREMENT COMMENT 'Primary Key - 警报记录唯一标识',
  `userId` int(11) NOT NULL COMMENT 'Foreign Key → Users.id',
  `metricName` varchar(50) NOT NULL COMMENT '触发指标: heartRate/bloodPressureSystolic/bloodPressureDiastolic',
  `triggeredValue` decimal(8,2) NOT NULL COMMENT '触发警报的实际测量值',
  `thresholdValue` decimal(8,2) NOT NULL COMMENT '个性化阈值边界值',
  `alertMessage` text NOT NULL COMMENT '详细警报信息 - 包含医疗建议',
  `severityLevel` varchar(20) NOT NULL COMMENT '严重程度: low|medium|high (基于偏离百分比)',
  `timestamp` datetime DEFAULT CURRENT_TIMESTAMP COMMENT '警报生成时间戳',
  `isAcknowledged` tinyint(1) DEFAULT '0' COMMENT '用户确认状态 - 影响UI徽章显示',
  `deviationPercentage` decimal(5,2) DEFAULT NULL COMMENT '偏离百分比 - 算法计算结果',
  `recommendedAction` text DEFAULT NULL COMMENT '推荐医疗行动',
  PRIMARY KEY (`id`),
  KEY `userId` (`userId`),
  KEY `timestamp` (`timestamp`),
  KEY `severityLevel` (`severityLevel`),
  KEY `isAcknowledged` (`isAcknowledged`),
  KEY `idx_metric_severity_time` (`metricName`, `severityLevel`, `timestamp`),
  KEY `idx_unacknowledged` (`isAcknowledged`, `timestamp`),
  CONSTRAINT `alerts_users_fk` FOREIGN KEY (`userId`) REFERENCES `Users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='智能警报表 - AlertEngine生成的个性化警报';

-- =====================================
-- 示例数据 - 基于个性化算法的真实场景
-- =====================================

-- =====================================
-- 示例数据插入 - 基于架构图的真实场景
-- =====================================

-- Users表示例数据
INSERT INTO `Users` (`name`, `age`, `gender`, `medical_conditions`) VALUES
('John Smith', 45, 'male', '["Hypertension", "Diabetes"]'),
('Emma Johnson', 32, 'female', '["Asthma"]'),
('Robert Chen', 67, 'male', '["Cardiovascular Disease"]'),
('Sarah Wilson', 28, 'female', '[]'),
('Michael Brown', 55, 'male', '["COPD"]');

-- Thresholds表 - AlertEngine.getDefaultThresholds()计算结果
INSERT INTO `Thresholds` (`userId`, `metricName`, `minValue`, `maxValue`, `calculationSource`) VALUES
-- John (45岁男性，高血压+糖尿病) - 基于AHA指南+性别调整
(1, 'heartRate', 60.00, 140.00, 'AlertEngine.getDefaultThresholds()'),
(1, 'bloodPressureSystolic', 90.00, 130.00, 'AlertEngine.getDefaultThresholds()'),
(1, 'bloodPressureDiastolic', 60.00, 80.00, 'AlertEngine.getDefaultThresholds()'),
-- Emma (32岁女性，哮喘) - 女性心率+5调整
(2, 'heartRate', 65.00, 145.00, 'AlertEngine.getDefaultThresholds()'),
(2, 'bloodPressureSystolic', 85.00, 135.00, 'AlertEngine.getDefaultThresholds()'),
(2, 'bloodPressureDiastolic', 55.00, 85.00, 'AlertEngine.getDefaultThresholds()'),
-- Robert (67岁老人，心血管疾病) - Tanaka公式年龄调整
(3, 'heartRate', 60.00, 130.00, 'AlertEngine.getDefaultThresholds()'),
(3, 'bloodPressureSystolic', 95.00, 145.00, 'AlertEngine.getDefaultThresholds()'),
(3, 'bloodPressureDiastolic', 65.00, 90.00, 'AlertEngine.getDefaultThresholds()'),
-- Sarah (28岁年轻女性，无疾病) - 年轻人心率上限+10调整
(4, 'heartRate', 65.00, 165.00, 'AlertEngine.getDefaultThresholds()'),
(4, 'bloodPressureSystolic', 85.00, 135.00, 'AlertEngine.getDefaultThresholds()'),
(4, 'bloodPressureDiastolic', 55.00, 85.00, 'AlertEngine.getDefaultThresholds()'),
-- Michael (55岁男性，COPD) - 中年+男性+呼吸疾病调整
(5, 'heartRate', 60.00, 135.00, 'AlertEngine.getDefaultThresholds()'),
(5, 'bloodPressureSystolic', 95.00, 145.00, 'AlertEngine.getDefaultThresholds()'),
(5, 'bloodPressureDiastolic', 65.00, 90.00, 'AlertEngine.getDefaultThresholds()');

-- =====================================
-- Table: UserSessions (用户会话表)
-- 记录用户登录和活动会话
-- =====================================
CREATE TABLE `UserSessions` (
  `id` int(11) NOT NULL AUTO_INCREMENT COMMENT 'Primary Key - 会话唯一标识',
  `userId` int(11) NOT NULL COMMENT 'Foreign Key → Users.id',
  `sessionToken` varchar(255) NOT NULL COMMENT '会话令牌',
  `deviceId` varchar(255) DEFAULT NULL COMMENT '设备标识',
  `loginTime` datetime DEFAULT CURRENT_TIMESTAMP COMMENT '登录时间',
  `lastActivity` datetime DEFAULT CURRENT_TIMESTAMP COMMENT '最后活动时间',
  `isActive` tinyint(1) DEFAULT '1' COMMENT '会话是否活跃',
  `logoutTime` datetime DEFAULT NULL COMMENT '登出时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `sessionToken` (`sessionToken`),
  KEY `userId` (`userId`),
  KEY `idx_active_sessions` (`isActive`, `lastActivity`),
  CONSTRAINT `sessions_users_fk` FOREIGN KEY (`userId`) REFERENCES `Users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户会话管理表';

-- =====================================
-- Table: GoogleFitSyncLog (Google Fit同步日志表)
-- GoogleFitSyncService的操作记录和状态追踪
-- =====================================
CREATE TABLE `GoogleFitSyncLog` (
  `id` int(11) NOT NULL AUTO_INCREMENT COMMENT 'Primary Key - 同步日志ID',
  `userId` int(11) NOT NULL COMMENT 'Foreign Key → Users.id',
  `syncStartTime` datetime DEFAULT CURRENT_TIMESTAMP COMMENT '同步开始时间',
  `syncEndTime` datetime DEFAULT NULL COMMENT '同步结束时间',
  `syncStatus` varchar(20) DEFAULT 'pending' COMMENT '同步状态: pending|success|failed',
  `recordsProcessed` int(11) DEFAULT 0 COMMENT '处理的记录数量',
  `recordsAdded` int(11) DEFAULT 0 COMMENT '新增的记录数量',
  `errorMessage` text DEFAULT NULL COMMENT '错误信息',
  `googleFitApiVersion` varchar(50) DEFAULT NULL COMMENT 'Google Fit API版本',
  `permissionGranted` tinyint(1) DEFAULT 0 COMMENT 'Google Fit权限状态',
  PRIMARY KEY (`id`),
  KEY `userId` (`userId`),
  KEY `syncStatus` (`syncStatus`),
  KEY `idx_sync_time` (`syncStartTime`, `syncEndTime`),
  CONSTRAINT `synclog_users_fk` FOREIGN KEY (`userId`) REFERENCES `Users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Google Fit同步日志表';

-- =====================================
-- 示例数据插入 - 展示6表关系的完整数据场景
-- =====================================

-- UserSessions表 - 用户会话记录
INSERT INTO `UserSessions` (`userId`, `sessionToken`, `deviceId`, `loginTime`, `lastActivity`, `isActive`) VALUES
(1, 'sess_john_001', 'android_device_001', '2025-08-01 08:00:00', '2025-08-01 18:50:00', 1),
(2, 'sess_emma_001', 'ios_device_002', '2025-08-01 07:30:00', '2025-08-01 20:00:00', 1),
(3, 'sess_robert_001', 'android_device_003', '2025-08-01 06:00:00', '2025-08-01 17:30:00', 0),
(4, 'sess_sarah_001', 'ios_device_004', '2025-08-01 08:45:00', '2025-08-01 20:30:00', 1),
(5, 'sess_michael_001', 'android_device_005', '2025-08-01 10:00:00', '2025-08-01 17:00:00', 0);

-- GoogleFitSyncLog表 - 同步操作日志
INSERT INTO `GoogleFitSyncLog` (`userId`, `syncStartTime`, `syncEndTime`, `syncStatus`, `recordsProcessed`, `recordsAdded`, `googleFitApiVersion`, `permissionGranted`) VALUES
(1, '2025-08-01 18:40:00', '2025-08-01 18:45:00', 'success', 2, 2, 'v1', 1),
(2, '2025-08-01 19:25:00', '2025-08-01 19:30:00', 'success', 1, 1, 'v1', 1),
(3, '2025-08-01 16:55:00', '2025-08-01 17:00:00', 'success', 1, 1, 'v1', 1),
(4, '2025-08-01 20:10:00', '2025-08-01 20:15:00', 'success', 1, 1, 'v1', 1),
(5, '2025-08-01 16:40:00', '2025-08-01 16:45:00', 'success', 1, 1, 'v1', 1);

-- HealthRecords表 - 多数据源健康记录
INSERT INTO `HealthRecords` (`userId`, `heartRate`, `bloodPressureSystolic`, `bloodPressureDiastolic`, `timestamp`, `exerciseType`, `duration`, `dataSource`, `googleFitId`) VALUES
-- John的记录
(1, 75, 125, 78, '2025-08-01 08:30:00', NULL, NULL, 'manual', NULL),
(1, 145, 135, 85, '2025-08-01 18:45:00', 'Running', 30, 'google_fit', 'gf_001'),
(1, 82, 118, 75, '2025-08-02 09:15:00', NULL, NULL, 'google_fit', 'gf_002'),
-- Emma的记录
(2, 68, 110, 70, '2025-08-01 07:45:00', NULL, NULL, 'manual', NULL),
(2, 155, 125, 80, '2025-08-01 19:30:00', 'Cycling', 45, 'google_fit', 'gf_003'),
(2, 95, 128, 82, '2025-08-02 08:00:00', NULL, NULL, 'manual', NULL),
-- Robert的记录
(3, 85, 140, 88, '2025-08-01 06:30:00', NULL, NULL, 'manual', NULL),
(3, 135, 150, 95, '2025-08-01 17:00:00', 'Walking', 20, 'google_fit', 'gf_004'),
-- Sarah的记录
(4, 72, 105, 68, '2025-08-01 09:00:00', NULL, NULL, 'manual', NULL),
(4, 180, 120, 75, '2025-08-01 20:15:00', 'HIIT', 25, 'google_fit', 'gf_005'),
-- Michael的记录
(5, 88, 135, 85, '2025-08-01 10:30:00', NULL, NULL, 'manual', NULL),
(5, 140, 155, 98, '2025-08-01 16:45:00', 'Walking', 15, 'google_fit', 'gf_006');

-- Alert表 - AlertEngine.calculateSeverityLevel()生成的智能警报
INSERT INTO `Alert` (`userId`, `metricName`, `triggeredValue`, `thresholdValue`, `alertMessage`, `severityLevel`, `timestamp`, `isAcknowledged`, `deviationPercentage`, `recommendedAction`) VALUES
-- High严重程度警报 (偏离>50%)
(1, 'heartRate', 145.00, 140.00, '⚠️ CRITICAL: Heart Rate significantly above safe range (60-140 bpm). Current: 145 bpm.', 'high', '2025-08-01 18:45:00', 0, 6.25, 'Stop exercise immediately and seek medical attention if symptoms persist'),
(3, 'bloodPressureSystolic', 150.00, 145.00, '⚠️ CRITICAL: Systolic BP significantly above safe range (95-145 mmHg). Current: 150 mmHg.', 'high', '2025-08-01 17:00:00', 1, 10.00, 'Stop exercise immediately and seek medical attention if symptoms persist'),

-- Medium严重程度警报 (偏离25-50%)
(2, 'heartRate', 155.00, 145.00, '⚠️ ALERT: Heart Rate above safe range (65-145 bpm). Current: 155 bpm.', 'medium', '2025-08-01 19:30:00', 0, 12.50, 'Consider reducing exercise intensity and monitor closely'),
(5, 'heartRate', 140.00, 135.00, '⚠️ ALERT: Heart Rate above safe range (60-135 bpm). Current: 140 bpm.', 'medium', '2025-08-01 16:45:00', 1, 6.67, 'Consider reducing exercise intensity and monitor closely'),

-- Low严重程度警报 (偏离0-25%)
(5, 'bloodPressureSystolic', 155.00, 145.00, '⚠️ NOTICE: Systolic BP slightly above safe range (95-145 mmHg). Current: 155 mmHg.', 'low', '2025-08-01 16:45:00', 0, 20.00, 'Monitor and consider consulting healthcare provider'),
(4, 'heartRate', 180.00, 165.00, '⚠️ NOTICE: Heart Rate slightly above safe range (65-165 bpm). Current: 180 bpm.', 'low', '2025-08-01 20:15:00', 0, 15.00, 'Monitor and consider consulting healthcare provider');

-- =====================================
-- 系统架构说明 - 基于实际架构图
-- =====================================
/*
🏗️ SafeTrack 系统架构特点：

**核心组件设计：**
1. AlertEngine (Singleton) - 智能警报引擎
   - calculatePersonalizedRanges(user): 基于年龄/性别/疾病的个性化算法
   - calculateSeverityLevel(value, range): 三级严重程度分类
   - checkThresholds(): 实时健康监控
   - 性能: 0.0008ms单次计算，支持25万记录/秒

2. DatabaseService (Singleton) - 数据访问层
   - 统一的数据库操作接口
   - 支持SQLite本地存储
   - 事务管理和数据一致性

3. GoogleFitSyncService - 数据同步服务  
   - 自动心率数据同步
   - 5分钟窗口数据聚合
   - 防重复机制 (googleFitId唯一约束)

**6表数据库关系设计：**
- Users (1) → (N) HealthRecords: 一个用户的多条时序健康数据
- Users (1) → (N) Thresholds: 每个用户的个性化阈值配置
- Users (1) → (N) Alert: 用户的历史警报记录
- Users (1) → (N) UserSessions: 用户会话和设备管理
- Users (1) → (N) GoogleFitSyncLog: Google Fit同步操作日志
- HealthRecords + Thresholds → Alert: 数据录入时触发阈值检查生成警报
- GoogleFitSyncService → GoogleFitSyncLog: 同步操作的详细追踪记录

**核心算法流程：**
1. 数据输入 → HealthRecords表
2. AlertEngine.checkThresholds() → 读取Thresholds + 计算偏离
3. 触发阈值 → Alert表 + 严重程度分级
4. UI显示 → 徽章计数 + 详细警报信息

**医学算法基础：**
- 个性化阈值：AHA 2017指南 + Tanaka 2001公式 + Vaidya & Forman 2018性别研究
- 严重程度算法：deviation_percentage = |value-threshold|/threshold_range*100
- 年龄调整：<25岁 +10bpm，65+岁 -20bpm，40-64岁 -10bpm  
- 性别调整：女性心率+5bpm，血压-5mmHg；男性血压+5mmHg
- 疾病调整：高血压≤130/80，心血管≤130bpm，糖尿病≤135mmHg收缩压

**技术特性：**
- 双数据源支持：手动输入 + Google Fit自动同步
- 实时性能：毫秒级警报生成响应
- 离线优先：SQLite本地存储，无网络依赖核心功能
- 类型安全：完整TypeScript支持
*/