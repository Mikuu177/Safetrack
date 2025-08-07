declare module 'react-native-google-fit' {
  export interface HeartRateSample {
    value: number;
    startDate: string;
    endDate: string;
  }

  export interface ActivitySample {
    type: string;
    startDate: string;
    endDate: string;
    calories?: number;
  }

  export interface Permission {
    accessType: 'read' | 'write';
    dataType: string;
  }

  export interface HeartRateOptions {
    startDate: string;
    endDate: string;
  }

  export interface ActivityOptions {
    startDate: string;
    endDate: string;
  }

  export interface GoogleFitInterface {
    checkIsSupported(): Promise<boolean>;
    requestPermission(permissions: Permission[]): Promise<boolean>;
    isAuthorized(): Promise<boolean>;
    getHeartRateSamples(options: HeartRateOptions): Promise<HeartRateSample[]>;
    getActivitySamples(options: ActivityOptions): Promise<ActivitySample[]>;
  }

  const GoogleFitInstance: GoogleFitInterface;
  export default GoogleFitInstance;
}