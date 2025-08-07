# Android依赖冲突解决方案

## 问题描述
在添加Google Fit集成后，出现了AndroidX和Android Support库之间的重复类错误：
```
Duplicate class android.support.v4.app.INotificationSideChannel found in modules 
androidx.core:core:1.13.1 and com.android.support:support-compat:27.1.1
```

## 已应用的解决方案

### 1. 降级Google Fit包版本
在 `package.json` 中：
```json
"react-native-google-fit": "^0.19.0"  // 从 ^0.21.0 降级
```

### 2. 启用AndroidX自动迁移
在 `android/gradle.properties` 中添加：
```gradle
android.useAndroidX=true
android.enableJetifier=true  // 新添加：自动转换第三方库
```

### 3. 强制排除旧支持库
在 `android/build.gradle` 的 `allprojects` 部分：
```gradle
allprojects {
    repositories {
        google()
        mavenCentral()
        maven { url "https://www.jitpack.io" }
    }
    
    configurations.all {
        resolutionStrategy {
            force 'androidx.core:core:1.13.1'
            force 'androidx.appcompat:appcompat:1.6.1'
            force 'androidx.activity:activity:1.8.2'
        }
        
        exclude group: 'com.android.support', module: 'support-compat'
        exclude group: 'com.android.support', module: 'support-core-utils'
        exclude group: 'com.android.support', module: 'support-core-ui'
        exclude group: 'com.android.support', module: 'support-v4'
        exclude group: 'com.android.support', module: 'support-annotations'
    }
}
```

### 4. App级别依赖强制
在 `android/app/build.gradle` 中：
```gradle
configurations {
    all {
        exclude group: 'com.android.support', module: 'support-compat'
        exclude group: 'com.android.support', module: 'support-core-utils'
        exclude group: 'com.android.support', module: 'support-core-ui'
        exclude group: 'com.android.support', module: 'support-v4'
        exclude group: 'com.android.support', module: 'support-annotations'
    }
}

dependencies {
    // ... 现有依赖 ...
    
    // 强制使用AndroidX版本
    implementation 'androidx.core:core:1.13.1'
    implementation 'androidx.appcompat:appcompat:1.6.1'
    implementation 'androidx.activity:activity:1.8.2'
}
```

## 构建步骤

### 方法1: Android Studio（推荐）
1. 打开Android Studio
2. File → Open → 选择 `SafeTrackClean/android/` 文件夹
3. 等待Gradle同步完成
4. Build → Clean Project
5. Build → Rebuild Project
6. 点击绿色运行按钮

### 方法2: 命令行（如果Windows路径问题已解决）
```bash
cd SafeTrackClean/android
./gradlew clean
./gradlew assembleDebug
```

## 验证
构建成功后，应该能够：
1. 启动应用不出现依赖冲突错误
2. 在设置中看到Google Fit同步选项
3. Google Fit功能正常工作

## 备注
- 使用0.19.0版本的Google Fit包可能在API兼容性上有所差异
- 如果仍有问题，可以考虑使用react-native-health作为替代方案
- 确保Android设备上安装了Google Play Services