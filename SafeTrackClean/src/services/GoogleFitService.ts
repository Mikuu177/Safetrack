import GoogleFit from 'react-native-google-fit';

export interface HeartRateData {
  heartRate: number;
  timestamp: number;
  googleFitId: string;
  dataSource: 'google_fit';
  exerciseType?: string;
  rawSampleCount?: number;
}

class GoogleFitService {
  private static instance: GoogleFitService;

  static getInstance(): GoogleFitService {
    if (!GoogleFitService.instance) {
      GoogleFitService.instance = new GoogleFitService();
    }
    return GoogleFitService.instance;
  }

  /**
   * 初始化Google Fit连接
   */
  async initializeConnection(): Promise<boolean> {
    const options = {
      scopes: [
        'https://www.googleapis.com/auth/fitness.heart_rate.read',
        'https://www.googleapis.com/auth/fitness.activity.read',
      ],
    };
    
    try {
      console.log('正在初始化Google Fit连接...');
      
      // 使用正确的authorize方法
      const result = await GoogleFit.authorize(options);
      if (!result.success) {
        throw new Error('需要Google Fit权限才能自动同步数据');
      }
      
      console.log('Google Fit连接成功');
      return true;
    } catch (error) {
      console.error('Google Fit连接失败:', error);
      throw error;
    }
  }

  /**
   * 检查现有权限
   */
  async checkExistingPermissions(): Promise<boolean> {
    try {
      await GoogleFit.checkIsAuthorized();
      return GoogleFit.isAuthorized;
    } catch (error) {
      console.error('检查Google Fit权限失败:', error);
      return false;
    }
  }

  /**
   * 测试连接状态
   */
  async testConnection(): Promise<void> {
    try {
      // 尝试获取少量数据来测试连接
      const testEndTime = new Date();
      const testStartTime = new Date(testEndTime.getTime() - 60 * 60 * 1000); // 1小时前
      
      await GoogleFit.getHeartRateSamples({
        startDate: testStartTime.toISOString(),
        endDate: testEndTime.toISOString(),
      });
      
      console.log('Google Fit连接测试成功');
    } catch (error) {
      console.error('Google Fit连接测试失败:', error);
      throw new Error('无法连接到Google Fit服务，请检查网络和权限');
    }
  }

  /**
   * 获取心率数据
   */
  async getHeartRateData(startTime: string, endTime: string): Promise<HeartRateData[]> {
    try {
      console.log(`获取Google Fit心率数据: ${startTime} 到 ${endTime}`);
      
      const samples = await GoogleFit.getHeartRateSamples({
        startDate: startTime,
        endDate: endTime,
      });
      
      console.log(`Google Fit返回 ${samples.length} 条原始心率数据`);
      
      return samples.map(sample => ({
        heartRate: Math.round(sample.value),
        timestamp: new Date(sample.startDate).getTime(),
        googleFitId: `gfit_${sample.startDate}_${sample.value}`,
        dataSource: 'google_fit' as const,
        rawSampleCount: 1,
      }));
    } catch (error) {
      console.error('获取Google Fit心率数据失败:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new Error(`数据获取失败: ${errorMessage}`);
    }
  }

  /**
   * 获取活动数据（用于运动上下文检测）
   */
  async getActivityData(startTime: string, endTime: string): Promise<any[]> {
    try {
      const activities = await GoogleFit.getActivitySamples({
        startDate: startTime,
        endDate: endTime,
      });
      
      console.log(`获取到 ${activities.length} 条活动数据`);
      return activities;
    } catch (error) {
      console.error('获取Google Fit活动数据失败:', error);
      return []; // 活动数据获取失败不影响心率同步
    }
  }

  /**
   * 断开连接
   */
  async disconnect(): Promise<void> {
    try {
      // Google Fit API 没有明确的disconnect方法
      // 这里主要是清理本地状态
      console.log('Google Fit连接已断开');
    } catch (error) {
      console.error('断开Google Fit连接失败:', error);
    }
  }
}

export default GoogleFitService;