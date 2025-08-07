import React, { createContext, useContext, useReducer, useEffect, ReactNode } from 'react';
import { AppContextType, User, HealthRecord, Threshold, Alert, GoogleFitState } from '../types';
import DatabaseService from '../database/DatabaseService';
import AlertEngine from '../utils/AlertEngine';
import AsyncStorage from '@react-native-async-storage/async-storage';
import GoogleFitPermissionService from '../services/GoogleFitPermissionService';
import GoogleFitSyncService from '../services/GoogleFitSyncService';

interface AppState {
  user: User | null;
  healthRecords: HealthRecord[];
  thresholds: Threshold[];
  alerts: Alert[];
  isDarkMode: boolean;
  isLoading: boolean;
  error: string | null;
  isUserSetupComplete: boolean;
  googleFit: GoogleFitState;
}

type AppAction =
  | { type: 'SET_USER'; payload: User | null }
  | { type: 'SET_HEALTH_RECORDS'; payload: HealthRecord[] }
  | { type: 'ADD_HEALTH_RECORD'; payload: HealthRecord }
  | { type: 'SET_THRESHOLDS'; payload: Threshold[] }
  | { type: 'SET_ALERTS'; payload: Alert[] }
  | { type: 'ADD_ALERT'; payload: Alert }
  | { type: 'ACKNOWLEDGE_ALERT'; payload: number }
  | { type: 'TOGGLE_THEME' }
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'SET_USER_SETUP_COMPLETE'; payload: boolean }
  | { type: 'GOOGLE_FIT_CONNECT_START' }
  | { type: 'GOOGLE_FIT_CONNECT_SUCCESS' }
  | { type: 'GOOGLE_FIT_CONNECT_ERROR'; payload: string }
  | { type: 'GOOGLE_FIT_SYNC_START' }
  | { type: 'GOOGLE_FIT_SYNC_SUCCESS'; payload: { timestamp: string; count: number } }
  | { type: 'GOOGLE_FIT_SYNC_ERROR'; payload: string }
  | { type: 'GOOGLE_FIT_DISCONNECT' };

const initialState: AppState = {
  user: null,
  healthRecords: [],
  thresholds: [],
  alerts: [],
  isDarkMode: false,
  isLoading: false,
  error: null,
  isUserSetupComplete: false,
  googleFit: {
    connected: false,
    lastSync: null,
    syncInProgress: false,
    syncError: null,
    autoSyncEnabled: true,
    totalSyncedRecords: 0,
  },
};

function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'SET_USER':
      return { ...state, user: action.payload };
    case 'SET_HEALTH_RECORDS':
      return { ...state, healthRecords: action.payload };
    case 'ADD_HEALTH_RECORD':
      return { 
        ...state, 
        healthRecords: [action.payload, ...state.healthRecords] 
      };
    case 'SET_THRESHOLDS':
      return { ...state, thresholds: action.payload };
    case 'SET_ALERTS':
      return { ...state, alerts: action.payload };
    case 'ADD_ALERT':
      return { 
        ...state, 
        alerts: [action.payload, ...state.alerts] 
      };
    case 'ACKNOWLEDGE_ALERT':
      return {
        ...state,
        alerts: state.alerts.map(alert =>
          alert.id === action.payload
            ? { ...alert, isAcknowledged: true }
            : alert
        ),
      };
    case 'TOGGLE_THEME':
      return { ...state, isDarkMode: !state.isDarkMode };
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    case 'SET_USER_SETUP_COMPLETE':
      return { ...state, isUserSetupComplete: action.payload };
    case 'GOOGLE_FIT_CONNECT_START':
      return { 
        ...state, 
        googleFit: { 
          ...state.googleFit, 
          syncInProgress: true, 
          syncError: null 
        } 
      };
    case 'GOOGLE_FIT_CONNECT_SUCCESS':
      return { 
        ...state, 
        googleFit: { 
          ...state.googleFit, 
          connected: true, 
          syncInProgress: false,
          syncError: null 
        } 
      };
    case 'GOOGLE_FIT_CONNECT_ERROR':
      return { 
        ...state, 
        googleFit: { 
          ...state.googleFit, 
          connected: false, 
          syncInProgress: false,
          syncError: action.payload 
        } 
      };
    case 'GOOGLE_FIT_SYNC_START':
      return { 
        ...state, 
        googleFit: { 
          ...state.googleFit, 
          syncInProgress: true,
          syncError: null 
        } 
      };
    case 'GOOGLE_FIT_SYNC_SUCCESS':
      return { 
        ...state, 
        googleFit: { 
          ...state.googleFit, 
          syncInProgress: false,
          lastSync: action.payload.timestamp,
          totalSyncedRecords: state.googleFit.totalSyncedRecords + action.payload.count,
          syncError: null 
        } 
      };
    case 'GOOGLE_FIT_SYNC_ERROR':
      return { 
        ...state, 
        googleFit: { 
          ...state.googleFit, 
          syncInProgress: false,
          syncError: action.payload 
        } 
      };
    case 'GOOGLE_FIT_DISCONNECT':
      return { 
        ...state, 
        googleFit: { 
          ...initialState.googleFit 
        } 
      };
    default:
      return state;
  }
}

const AppContext = createContext<AppContextType | undefined>(undefined);

interface AppProviderProps {
  children: ReactNode;
}

export function AppProvider({ children }: AppProviderProps) {
  const [state, dispatch] = useReducer(appReducer, initialState);
  const dbService = DatabaseService.getInstance();
  const alertEngine = AlertEngine.getInstance();

  // Initialize user data on app start
  useEffect(() => {
    initializeApp();
  }, []);

  const initializeApp = async () => {
    try {
      dispatch({ type: 'SET_LOADING', payload: true });
      
      // Check if user exists
      const user = await dbService.getUserById(1);
      
      if (user) {
        dispatch({ type: 'SET_USER', payload: user });
        dispatch({ type: 'SET_USER_SETUP_COMPLETE', payload: true });
        await loadUserData(user.id);
      } else {
        // No user exists, need to show setup screen
        dispatch({ type: 'SET_USER_SETUP_COMPLETE', payload: false });
      }
    } catch (error) {
      console.error('Error initializing app:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to initialize app' });
    } finally {
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  };

  const loadUserData = async (userId: number) => {
    try {
      const [healthRecords, thresholds, alerts] = await Promise.all([
        dbService.getHealthRecordsByUserId(userId),
        dbService.getThresholdsByUserId(userId),
        dbService.getAlertsByUserId(userId),
      ]);

      dispatch({ type: 'SET_HEALTH_RECORDS', payload: healthRecords });
      dispatch({ type: 'SET_THRESHOLDS', payload: thresholds });
      dispatch({ type: 'SET_ALERTS', payload: alerts });
    } catch (error) {
      console.error('Error loading user data:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to load user data' });
    }
  };

  const createUserProfile = async (profile: Omit<User, 'id' | 'createdAt' | 'updatedAt'>) => {
    try {
      dispatch({ type: 'SET_LOADING', payload: true });
      
      // Create user in database
      const userId = await dbService.createUser(profile);
      
      // Create personalized thresholds based on user profile
      const defaultThresholds = AlertEngine.getDefaultThresholds(
        userId, 
        profile.medicalConditions,
        profile.age,
        profile.gender
      );
      
      for (const threshold of defaultThresholds) {
        await dbService.createThreshold(threshold);
      }
      
      // Load the created user
      const user = await dbService.getUserById(userId);
      if (user) {
        dispatch({ type: 'SET_USER', payload: user });
        dispatch({ type: 'SET_USER_SETUP_COMPLETE', payload: true });
        await loadUserData(user.id);
      }
    } catch (error) {
      console.error('Error creating user profile:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to create user profile' });
      throw error;
    } finally {
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  };

  const setUser = (user: User | null) => {
    dispatch({ type: 'SET_USER', payload: user });
    if (user) {
      loadUserData(user.id);
    }
  };

  const addHealthRecord = async (record: Omit<HealthRecord, 'id' | 'timestamp'>) => {
    try {
      if (!state.user) return;

      const recordId = await dbService.addHealthRecord(record);
      const fullRecord: HealthRecord = {
        ...record,
        id: recordId,
        timestamp: new Date().toISOString(),
      };

      dispatch({ type: 'ADD_HEALTH_RECORD', payload: fullRecord });

      // Check thresholds and create alerts if needed
      const thresholdResult = await alertEngine.checkThresholds(state.user.id, fullRecord);
      
      // Reload alerts to get the latest ones
      const alerts = await dbService.getAlertsByUserId(state.user.id);
      dispatch({ type: 'SET_ALERTS', payload: alerts });

    } catch (error) {
      console.error('Error adding health record:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to save health record' });
    }
  };

  const updateThresholds = async (newThresholds: Threshold[]) => {
    try {
      if (!state.user) return;

      // Update thresholds in database
      for (const threshold of newThresholds) {
        if (threshold.id) {
          await dbService.updateThreshold(threshold.id, threshold);
        } else {
          await dbService.createThreshold(threshold);
        }
      }

      // Reload thresholds from database
      const updatedThresholds = await dbService.getThresholdsByUserId(state.user.id);
      dispatch({ type: 'SET_THRESHOLDS', payload: updatedThresholds });
    } catch (error) {
      console.error('Error updating thresholds:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to update thresholds' });
    }
  };

  const acknowledgeAlert = async (alertId: number) => {
    try {
      await dbService.acknowledgeAlert(alertId);
      dispatch({ type: 'ACKNOWLEDGE_ALERT', payload: alertId });
    } catch (error) {
      console.error('Error acknowledging alert:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to acknowledge alert' });
    }
  };

  const toggleTheme = () => {
    dispatch({ type: 'TOGGLE_THEME' });
  };

  const connectGoogleFit = async () => {
    try {
      dispatch({ type: 'GOOGLE_FIT_CONNECT_START' });
      
      // 步骤1: 申请权限
      const permissionResult = await GoogleFitPermissionService.requestPermissions();
      if (!permissionResult.granted) {
        throw new Error(permissionResult.error || '权限申请失败');
      }
      
      // 步骤2: 执行首次同步
      const syncService = GoogleFitSyncService.getInstance();
      const syncResult = await syncService.performInitialSync();
      
      // 步骤3: 保存连接状态
      await AsyncStorage.setItem('googleFitEnabled', 'true');
      
      dispatch({ type: 'GOOGLE_FIT_CONNECT_SUCCESS' });
      dispatch({ 
        type: 'GOOGLE_FIT_SYNC_SUCCESS', 
        payload: { 
          timestamp: syncResult.timestamp, 
          count: syncResult.count 
        } 
      });
      
      // 重新加载健康记录以包含同步的数据
      if (state.user) {
        await loadUserData(state.user.id);
      }
      
    } catch (error) {
      console.error('Google Fit连接失败:', error);
      const errorMessage = error instanceof Error ? error.message : '连接失败';
      dispatch({ 
        type: 'GOOGLE_FIT_CONNECT_ERROR', 
        payload: errorMessage 
      });
      throw error;
    }
  };

  const disconnectGoogleFit = async () => {
    try {
      // 清除本地存储
      await AsyncStorage.removeItem('googleFitEnabled');
      await AsyncStorage.removeItem('lastGoogleFitSync');
      
      dispatch({ type: 'GOOGLE_FIT_DISCONNECT' });
      
    } catch (error) {
      console.error('Google Fit断开失败:', error);
    }
  };

  const syncGoogleFitData = async () => {
    try {
      dispatch({ type: 'GOOGLE_FIT_SYNC_START' });
      
      const syncService = GoogleFitSyncService.getInstance();
      const syncResult = await syncService.performIncrementalSync();
      
      dispatch({ 
        type: 'GOOGLE_FIT_SYNC_SUCCESS', 
        payload: { 
          timestamp: syncResult.timestamp, 
          count: syncResult.count 
        } 
      });
      
      // 重新加载健康记录
      if (state.user) {
        await loadUserData(state.user.id);
      }
      
    } catch (error) {
      console.error('Google Fit同步失败:', error);
      const errorMessage = error instanceof Error ? error.message : '同步失败';
      dispatch({ 
        type: 'GOOGLE_FIT_SYNC_ERROR', 
        payload: errorMessage 
      });
      throw error;
    }
  };

  const contextValue: AppContextType = {
    ...state,
    setUser,
    addHealthRecord,
    updateThresholds,
    acknowledgeAlert,
    toggleTheme,
    createUserProfile,
    connectGoogleFit,
    disconnectGoogleFit,
    syncGoogleFitData,
  };

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextType {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}