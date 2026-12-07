# Android 安装包

APK是本工具的Android客户端，提供离线欢迎页、可更换的工作台地址、CSV上传和文本文件导出。安装包不包含Next.js后端、模型、Dify密钥或个人数据，也不会把电脑的127.0.0.1当成手机可用服务。

首次打开点击顶部「服务设置」，填写已运行本项目的网页服务地址。HTTPS可用于远程服务；同一Wi-Fi可使用电脑的局域网HTTP地址。需要使用网页工作台的地址，不能直接填Dify API或模型API。无服务地址时显示欢迎页，真实生成和聊天须等待后端可访问。

模型、训练集Dify和评测集Dify仍在网页的接入设置里分别配置。把源码发布到GitHub不等于部署后端，GitHub Pages无法运行本项目API。当前本机服务绑定127.0.0.1；如果后续公开部署，需要先补充用户认证、凭据隔离和服务端访问控制，不能直接暴露当前本机配置接口。

## 构建

GitHub Actions自动运行网页测试、类型检查和生产构建，同时使用Java17、Gradle8.9、AGP8.7.3、Android35构建APK。Actions产物 `evalstudio-android-apk` 包含APK和SHA256。所有Action固定至提交哈希，不在CI注入模型或Dify密钥。

构建显式使用 [setup-android](https://github.com/android-actions/setup-android)（MIT）安装固定的11076708版SDK命令行工具，不依赖执行器预装sdkmanager；它会按构建需要接受Android SDK许可并安装平台组件。

本地已安装Java17和Android SDK时：

```text
gradle -p android_app assembleDebug lintDebug
```

当前产物是默认调试签名的测试安装包，不是应用商店发行版。后续正式发布应使用独立、妥善保存的签名密钥，并维护versionCode升级。Android最低8.0（API26），target/compile为35。

底部系统栏使用深绿背景兼容API26；局域网明文地址仅允许10/8、172.16/12、192.168/16的有效IPv4地址。

## 原生能力与限制

- 系统文件选择器上传CSV，无需读取所有存储的权限。
- 网页的MD、JSONL、CSV文本导出通过绑定当前服务Origin的WebMessagePort交给Android系统「保存到」窗口；每次保存均由用户选择位置，单文件上限8MB。
- 网页跳转仅在配置的Origin内留在应用，外部HTTP/HTTPS链接交给系统浏览器；不忽略TLS证书错误，不申请相机或麦克风权限。
- 没有Android设备时，只能验证编译、Lint、APK包信息及签名，不能据此声称已经真机验证文件选择和导出交互。

复用选型比较了[原生WebView模板](https://github.com/51762344/android-web-app-wrapper)、[webox](https://github.com/willvar/webox)与现有Next.js项目。当前需要服务地址配置及文本导出，因此使用Android自带WebView和系统文件接口，不引入整套跨平台运行时或额外Android运行依赖。构建依赖使用Google官方Android Gradle Plugin，Java源代码通过小模块隔离设置、文件选择和导出。
