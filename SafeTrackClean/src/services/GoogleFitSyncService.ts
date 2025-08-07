import AsyncStorage from '@react-native-async-storage/async-storage';
import GoogleFitService, { HeartRateData } from './GoogleFitService';
import DatabaseService from '../database/DatabaseService';
import AlertEngine from '../utils/AlertEngine';

export interface SyncResult {
  count: number;
  alerts: any[];
  duration: number;
  timestamp: string;
}

class GoogleFitSyncService {
  private static instance: GoogleFitSyncService;

  static getInstance(): GoogleFitSyncService {
    if (!GoogleFitSyncService.instance) {
      GoogleFitSyncService.instance = new GoogleFitSyncService();
    }
    return GoogleFitSyncService.instance;
  }

  /**
   * 执行首次数据同步（过去7天）
   */
  async performInitialSync(): Promise<SyncResult> {
    const syncStartTime = Date.now();
    
    try {
      console.log('开始Google Fit首次数据同步...');
      
      // 获取过去7天的数据作为初始同步
      const endTime = new Date();
      const startTime = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      
      console.log(`同步时间范围: ${startTime.toISOString()} 到 ${endTime.toISOString()}`);
      
      // 获取Google Fit服务实例
      const googleFitService = GoogleFitService.getInstance();
      
      // 获取原始心率数据
      const rawHeartRateData = await googleFitService.getHeartRateData(
        startTime.toISOString(),
        endTime.toISOString()
      );
      
      console.log(`获取到 ${rawHeartRateData.length} 条原始心率数据`);
      
      if (rawHeartRateData.length === 0) {
        console.log('未发现心率数据，同步完成');
        await AsyncStorage.setItem('lastGoogleFitSync', endTime.toISOString());
        return {
          count: 0,
          alerts: [],
          duration: Date.now() - syncStartTime,
          timestamp: endTime.toISOString()
        };
      }
      
      // 数据预处理和去重
      const processedData = await this.processAndDeduplicateData(rawHeartRateData);
      console.log(`处理后数据: ${processedData.length} 条记录`);
      
      // 批量插入数据库
      const { insertedCount, alertsGenerated } = await this.insertHealthRecords(processedData);
      
      // 更新最后同步时间戳
      await AsyncStorage.setItem('lastGoogleFitSync', endTime.toISOString());
      
      const syncDuration = Date.now() - syncStartTime;
      
      console.log(`首次同步完成: ${insertedCount}条新记录, ${alertsGenerated.length}个警报, 耗时${syncDuration}ms`);
      
      return {
        count: insertedCount,
        alerts: alertsGenerated,
        duration: syncDuration,
        timestamp: endTime.toISOString()
      };
      
    } catch (error) {
      console.error('首次同步失败:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new Error(`数据同步失败: ${errorMessage}`);
    }
  }

  /**
   * 执行增量数据同步
   */
  async performIncrementalSync(): Promise<SyncResult> {
    const syncStartTime = Date.now();
    
    try {
      // 获取最后同步时间
      const lastSyncString = await AsyncStorage.getItem('lastGoogleFitSync');
      const lastSync = lastSyncString ? new Date(lastSyncString) : new Date(Date.now() - 60*60*1000); // 默认1小时前
      
      const now = new Date();
      
      console.log(`增量同步: ${lastSync.toISOString()} 到 ${now.toISOString()}`);
      
      // 获取Google Fit服务实例
      const googleFitService = GoogleFitService.getInstance();
      
      // 获取增量数据
      const newData = await googleFitService.getHeartRateData(
        lastSync.toISOString(),
        now.toISOString()
      );
      
      if (newData.length === 0) {
        console.log('无新数据需要同步');
        return {
          count: 0,
          alerts: [],
          duration: Date.now() - syncStartTime,
          timestamp: now.toISOString()
        };
      }
      
      console.log(`增量同步获取到 ${newData.length} 条新数据`);
      
      // 处理新数据
      const processedData = await this.processAndDeduplicateData(newData);
      
      // 插入数据库并检查警报
      const { insertedCount, alertsGenerated } = await this.insertHealthRecords(processedData);
      
      // 更新同步时间
      await AsyncStorage.setItem('lastGoogleFitSync', now.toISOString());
      
      const syncDuration = Date.now() - syncStartTime;
      
      console.log(`增量同步完成: ${insertedCount} 条新记录, ${alertsGenerated.length}个警报, 耗时${syncDuration}ms`);
      
      return {
        count: insertedCount,
        alerts: alertsGenerated,
        duration: syncDuration,
        timestamp: now.toISOString()
      };
      
    } catch (error) {
      console.error('增量同步失败:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new Error(`增量同步失败: ${errorMessage}`);
    }
  }

  /**
   * 数据处理和去重逻辑
   */
  private async processAndDeduplicateData(rawData: HeartRateData[]): Promise<HeartRateData[]> {
    if (rawData.length === 0) return [];
    
    // 按时间排序
    const sortedData = rawData.sort((a, b) => a.timestamp - b.timestamp);
    
    // 数据聚合：每5分钟窗口内取平均值
    const windowSize = 5 * 60 * 1000; // 5分钟
    const aggregatedData: HeartRateData[] = [];
    let currentWindow: number | null = null;
    let windowData: HeartRateData[] = [];
    
    for (const sample of sortedData) {
      const windowStart = Math.floor(sample.timestamp / windowSize) * windowSize;
      
      if (currentWindow !== windowStart) {
        // 处理上一个窗口的数据
        if (windowData.length > 0 && currentWindow !== null) {
          const avgHeartRate = Math.round(
            windowData.reduce((sum, s) => sum + s.heartRate, 0) / windowData.length
          );
          
          aggregatedData.push({
            heartRate: avgHeartRate,
            timestamp: currentWindow,
            dataSource: 'google_fit' as const,
            googleFitId: `gfit_${currentWindow}_${avgHeartRate}`,
            exerciseType: this.detectExerciseContext(windowData),
            rawSampleCount: windowData.length
          });
        }
        
        // 开始新窗口
        currentWindow = windowStart;
        windowData = [sample];
      } else {
        windowData.push(sample);
      }
    }
    
    // 处理最后一个窗口
    if (windowData.length > 0 && currentWindow !== null) {
      const avgHeartRate = Math.round(
        windowData.reduce((sum, s) => sum + s.heartRate, 0) / windowData.length
      );
      
      aggregatedData.push({
        heartRate: avgHeartRate,
        timestamp: currentWindow,
        dataSource: 'google_fit',
        googleFitId: `gfit_${currentWindow}_${avgHeartRate}`,
        exerciseType: this.detectExerciseContext(windowData),
        rawSampleCount: windowData.length
      });
    }
    
    console.log(`数据聚合: ${rawData.length} 条原始数据 -> ${aggregatedData.length} 条聚合数据`);
    
    return aggregatedData;
  }

  /**
   * 简单的运动上下文检测
   */
  private detectExerciseContext(samples: HeartRateData[]): string | undefined {
    const avgHeartRate = samples.reduce((sum, s) => sum + s.heartRate, 0) / samples.length;
    
    if (avgHeartRate > 130) return 'High Intensity';
    if (avgHeartRate > 100) return 'Moderate Activity'; 
    return undefined; // 静息状态不标记
  }

  /**
   * 插入健康记录并检查警报
   */
  private async insertHealthRecords(processedData: HeartRateData[]): Promise<{
    insertedCount: number;
    alertsGenerated: any[];
  }> {
    let insertedCount = 0;
    const alertsGenerated: any[] = [];
    
    const dbService = DatabaseService.getInstance();
    const user = await dbService.getUserById(1); // 假设用户ID是1
    
    if (!user) {
      throw new Error('用户不存在，无法同步数据');
    }
    
    for (const record of processedData) {
      try {
        // 检查是否已存在相同的Google Fit记录
        const exists = await this.checkRecordExists(record.googleFitId);
        if (!exists) {
          // 转换为数据库记录格式
          const dbRecord = {
            userId: user.id,
            heartRate: record.heartRate,
            bloodPressureSystolic: 0, // Google Fit只有心率数据
            bloodPressureDiastolic: 0, // Google Fit只有心率数据
            exerciseType: record.exerciseType || undefined,
            duration: undefined,
            dataSource: 'google_fit' as const,
            googleFitId: record.googleFitId
          };
          
          await dbService.addHealthRecord(dbRecord);
          insertedCount++;
          
          // 检查是否触发警报
          const alertEngine = AlertEngine.getInstance();
          const alerts = await alertEngine.checkThresholds(user.id, {
            ...dbRecord,
            id: 0, // 临时ID，实际会在数据库中生成
            timestamp: new Date(record.timestamp).toISOString(),
          });
          
          if (Array.isArray(alerts)) {
            alertsGenerated.push(...alerts);
          }
        }
      } catch (error) {
        console.error('插入记录失败:', record, error);
      }
    }
    
    return { insertedCount, alertsGenerated };
  }

  /**
   * 检查记录是否已存在
   */
  private async checkRecordExists(googleFitId: string): Promise<boolean> {
    try {
      const dbService = DatabaseService.getInstance();
      return await dbService.checkRecordExistsByGoogleFitId(googleFitId);
    } catch (error) {
      console.error('检查记录是否存在失败:', error);
      return false; // 如果检查失败，允许插入（可能重复，但不影响功能）
    }
  }

  /**
   * 清除同步历史（用于重置）
   */
  async clearSyncHistory(): Promise<void> {
    try {
      await AsyncStorage.removeItem('lastGoogleFitSync');
      console.log('Google Fit同步历史已清除');
    } catch (error) {
      console.error('清除同步历史失败:', error);
    }
  }
}

export default GoogleFitSyncService;