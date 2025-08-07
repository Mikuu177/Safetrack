import GoogleFit from 'react-native-google-fit';

export interface PermissionResult {
  granted: boolean;
  error?: string;
}

class GoogleFitPermissionService {
  /**
   * 申请Google Fit权限
   */
  static async requestPermissions(): Promise<PermissionResult> {
    const options = {
      scopes: [
        'https://www.googleapis.com/auth/fitness.heart_rate.read',
        'https://www.googleapis.com/auth/fitness.activity.read',
      ],
    };
    
    try {
      console.log('开始申请Google Fit权限...');
      
      // 使用正确的authorize方法
      const result = await GoogleFit.authorize(options);
      const granted = result.success;
      if (!granted) {
        return {
          granted: false,
          error: '需要Google Fit权限才能自动同步健康数据。请在设置中启用权限。'
        };
      }
      
      console.log('Google Fit权限申请成功');
      return { granted: true };
      
    } catch (error) {
      console.error('Google Fit权限申请失败:', error);
      
      let errorMessage = '权限申请失败';
      const errorMsg = error instanceof Error ? error.message : '';
      
      if (errorMsg.includes('not supported')) {
        errorMessage = '设备不支持Google Fit';
      } else if (errorMsg.includes('network')) {
        errorMessage = '网络连接问题，请检查网络后重试';
      } else if (errorMsg.includes('user')) {
        errorMessage = '用户拒绝了权限请求';
      }
      
      return {
        granted: false,
        error: errorMessage
      };
    }
  }
  
  /**
   * 检查现有权限状态
   */
  static async checkExistingPermissions(): Promise<boolean> {
    try {
      await GoogleFit.checkIsAuthorized();
      console.log(`Google Fit权限状态: ${GoogleFit.isAuthorized ? '已授权' : '未授权'}`);
      return GoogleFit.isAuthorized;
    } catch (error) {
      console.error('检查Google Fit权限状态失败:', error);
      return false;
    }
  }
  
  /**
   * 获取权限状态详情
   */
  static async getPermissionDetails(): Promise<{
    isSupported: boolean;
    isAuthorized: boolean;
    availableDataTypes: string[];
  }> {
    try {
      // 检查授权状态
      await GoogleFit.checkIsAuthorized();
      const isAuthorized = GoogleFit.isAuthorized;
      const isSupported = true;
      
      // 获取可用的数据类型
      const availableDataTypes = [
        'com.google.heart_rate.bpm',
        'com.google.activity.samples',
        'com.google.step_count.delta'
      ];
      
      return {
        isSupported,
        isAuthorized,
        availableDataTypes: isSupported ? availableDataTypes : [],
      };
    } catch (error) {
      console.error('获取Google Fit权限详情失败:', error);
      return {
        isSupported: false,
        isAuthorized: false,
        availableDataTypes: [],
      };
    }
  }
  
  /**
   * 撤销权限（注意：这个操作通常需要用户在Google设置中手动完成）
   */
  static async revokePermissions(): Promise<void> {
    console.log('提示用户在Google设置中撤销SafeTrack的权限');
    // Google Fit API通常不提供程序化撤销权限的方法
    // 用户需要在Google账户设置中手动撤销
  }
}

export default GoogleFitPermissionService;