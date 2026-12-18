# Học Android Automotive — từ app điện thoại đến head unit trên xe

> **Mục tiêu:** sau tài liệu này, bạn có thể:
> - phân biệt Android Auto, Android Automotive OS và Android thường;
> - đọc và vẽ luồng dữ liệu từ ECU đến Compose UI;
> - giải thích VHAL, CarService, Binder/AIDL, HAL và system service;
> - thiết kế repository và ViewModel không phụ thuộc cứng vào thiết bị xe;
> - dùng app [Android Automotive Lab](../apps/nihongo-android/app/src/main/java/com/edu/nihongo/presentation/automotive/AutomotiveLabScreen.kt) để học mock vehicle state;
> - trả lời các câu phỏng vấn Android Engineer cho dự án automotive.
>
> **Cần biết trước:** [lộ trình Android cơ bản](./learn-android-kotlin.md), [kiến trúc](./learn-android-architecture.md), [framework và Binder](./learn-android-framework.md).
>
> **Thời gian:** 4–6 tuần; thực hành ít nhất 90 phút mỗi tuần.

## 1. Ba khái niệm hay bị nhầm

| Thuật ngữ | Chạy ở đâu | App của bạn làm gì |
|---|---|---|
| Android phone | Điện thoại, tablet | Giao tiếp API, camera, notification, Bluetooth |
| Android Auto | Phone Android chạy app; màn hình xe hiển thị Android Auto | App phone được Car App Library render lên head unit |
| Android Automotive OS (AAOS) | Hệ điều hành cài trực tiếp trên head unit | App và hệ thống xe cùng chạy trên Android |

**Android Automotive emulator** không thay thế xe thật, nhưng cho phép thử AAOS, CarService và một số dữ liệu mô phỏng. Khi bước sang xe thật, bạn còn thêm CAN/LIN/Ethernet, ECU, safety, permission và quy trình OEM.

## 2. Kiến trúc thực tế

```text
┌─────────────────────────┐
│ Compose UI              │
│ VehicleDashboardScreen  │
└────────────┬────────────┘
             │ State / Flow
┌────────────▼────────────┐
│ ViewModel / UseCase     │
└────────────┬────────────┘
             │ Interface
┌────────────▼────────────┐
│ VehicleRepository       │
└────────────┬────────────┘
             │ subscribe / get
┌────────────▼────────────┐
│ CarService / AIDL HAL   │
└────────────┬────────────┘
             │ property
┌────────────▼────────────┐
│ VHAL                    │
└────────────┬────────────┘
             │ bus
┌────────────▼────────────┐
│ ECU / CAN / LIN / Ethernet│
└─────────────────────────┘
```

Nguyên tắc:

- UI không import `CarManager`, VHAL property hoặc CAN.
- Repository chuyển property xe thành domain model.
- Mock repository thay thế nguồn xe trong unit test.
- HAL/framework chịu quyền, IPC và bộ lọc tín hiệu.
- App không gửi tín hiệu điều khiển an toàn nếu chưa biết quyền và trạng thái xe.

## 3. Từ khóa Automotive

| Từ khóa | Ý nghĩa |
|---|---|
| AAOS | Android chạy trong xe |
| VHAL | Vehicle HAL, lớp trung gian giữa framework và dữ liệu xe |
| Vehicle property | Dữ liệu hoặc điều khiển: speed, gear, HVAC, battery, lights |
| `VehiclePropertyManager` | API truy cập property ở mức HAL/framework |
| `CarManager` | Hệ thống lấy service xe theo domain |
| `CarPropertyManager` | Đăng ký callback, đọc/ghi property xe |
| `system_server` | Tiến trình chứa Android system service |
| Binder/AIDL | IPC giữa app và system/service |
| HAL | Lớp trừu tượng phần cứng |
| SELinux | Quyền truy cập bắt buộc ở mức OS |
| CAN/LIN/Ethernet | Bus/mạng vật lý giữa ECU và hệ thống xe |
| ECU | Electronic Control Unit điều khiển một hệ thống trên xe |
| OTA | Cập nhật phần mềm xe/infotainment |
| Safety state | Trạng thái lái, parked, gear, ignition dùng để giới hạn thao tác |

## 4. Lab trong project

Từ màn Home, mở **Android Automotive Lab**. Lab có ba tab:

1. **Vehicle:** mô phỏng ignition, tốc độ, pin EV, đèn và cabin temperature.
2. **Kiến trúc:** xem luồng ECU → HAL → framework → app.
3. **Phỏng vấn:** bấm câu hỏi để xem gợi ý trả lời.

Lab dùng `VehicleState` để mô phỏng kết quả từ repository. Để nâng cấp lab thành project thật:

```kotlin
data class VehicleState(
    val ignition: IgnitionState,
    val speedKph: Int,
    val batteryPercent: Int,
    val cabinTemperatureC: Int,
    val headlightsOn: Boolean,
)

interface VehicleRepository {
    fun observeState(): Flow<VehicleState>
    suspend fun setTemperature(celsius: Int)
    suspend fun setHeadlights(enabled: Boolean)
}
```

Sau đó thay mock implementation bằng implementation bọc `CarPropertyManager`/vehicle property API trong môi trường có AAOS.

**Luôn giữ mock implementation**. Unit test và UI test nên chạy hoàn toàn offline, không phụ thuộc xe thật.

## 5. Lifecycle Automotive

App phone tập trung Activity, app xe còn cần:

- ignition thay đổi;
- xe chuyển từ parked sang driving;
- head unit mất/khôi phục focus;
- app vào background;
- screen off hoặc suspend;
- screen bị xe/ứng dụng khác chiếm;
- disconnect/reconnect vehicle HAL.

Ví dụ ViewModel:

```kotlin
@HiltViewModel
class VehicleDashboardViewModel @Inject constructor(
    private val vehicleRepository: VehicleRepository,
) : ViewModel() {
    val state = vehicleRepository
        .observeState()
        .catch { emit(VehicleStateUnavailable) }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000),
            initialValue = VehicleStateLoading,
        )
}
```

Khi xe vào trạng thái lái, UI nên ngăn thao tác distraction như nhập văn bản hoặc điều khiển phức tạp. Quy tắc cụ thể do OEM, hãng xe và regional safety requirement quyết định.

## 6. Subscribe hay poll

Ưu tiên subscribe property thay đổi:

```text
subscribe(propertyId, rate)
  ─▶ callback khi dữ liệu đổi
  ─▶ cập nhật Flow
  ─▶ Compose recompose
```

Đánh đổi:

- Subscribe: ít code polling, phản hồi nhanh, nhưng tăng số callback và pin nếu đặt rate quá cao.
- Poll: đơn giản nhưng dễ stale, overhead cao và khó test timing.
- Cache stale: giữ giá trị cũ khi HAL tạm mất kết nối, kèm timestamp và trạng thái lỗi.

## 7. Binder, AIDL và VHAL

Binder có vai trò quan trọng:

```text
App
  → AIDL/Car API
  → system service hoặc native vehicle service
  → Binder
  → VHAL
  → HAL
  → CAN hoặc bus xe
```

Một lời gọi ghi `setTemperature(22)` không chạy trực tiếp trên ECU. Nó đi qua Proxy/Stub, quyền, framework và HAL. Trong [lab AIDL](./learn-android-framework.md#5-lab-bound-service-bằng-aidl-ở-tiến-trình-riêng) bạn đã thấy cùng mô hình IPC bằng Binder.

Câu hỏi phỏng vấn hay gặp:

**Q: Vì sao không gọi HAL trực tiếp từ app?**

> Vì app nằm trong sandbox, không được tự ý truy cập hardware và không biết quyền/device abstraction của từng OEM. HAL được trưng bày qua framework, system service hoặc API được cấp quyền. IPC, SELinux và vehicle property policy nằm ở các lớp bảo vệ này.

## 8. Lộ trình học 6 tuần

### Tuần 1 — nền tảng

- Hoàn thành lab trong app hiện tại.
- Vẽ lại luồng ECU → UI.
- Viết unit test cho các hàm ignition và temperature.
- Ôn lifecycle, Coroutine, Flow, Hilt.

### Tuần 2 — IPC

- Chạy lab AIDL trong app.
- Quan sát hai tiến trình bằng `adb shell ps`.
- Gọi đồng bộ và `oneway` callback.
- Bài tập: thêm `linkToDeath`.

### Tuần 3 — kiến trúc Automotive

- Tách `VehicleRepository` và fake implementation.
- Viết `VehicleStateViewModel`.
- Viết test subscribe/unsubscribe.
- Xử lý disconnected/unknown property.

### Tuần 4 — emulator

- Cài Android Studio Emulator với Automotive image nếu SDK cho phép.
- Làm quen Android Automotive settings.
- Đọc `adb shell dumpsys` theo tài liệu OEM.
- Mô phỏng ignition hoặc property bằng emulator tool nếu hãng cung cấp.

### Tuần 5 — AOSP/framework

- Học hệ thống build, `system_server`, SELinux cơ bản.
- Tìm hiểu `CarService`, `VehiclePropertyManager`.
- Đọc log framework và HAL.
- Không sửa HAL thật khi chưa có nhánh xe/lab riêng.

### Tuần 6 — phỏng vấn và demo

- Chạy một màn demo offline.
- Giải thích từng lớp trong 5 phút.
- Chuẩn bị hai ví dụ bug:
  - callback chạy sau lifecycle;
  - stale state khi disconnect.
- Mô tả cách viết test và debug bằng `adb logcat`.

## 9. Bài tập thực hành

### Bài 1 — fake vehicle

Thêm `FakeVehicleRepository` để trả:

- ignition = OFF;
- speed = 0;
- temperature = 22;
- battery = 78.

Viết test:

- OFF thì tốc độ bị ép về 0;
- temperature không thấp hơn 16;
- temperature không cao hơn 30;
- ignition OFF → ACC → ON → OFF.

### Bài 2 — disconnected state

Repository phát ra ba trạng thái:

```text
Loading
Available(VehicleState)
Unavailable(reason)
```

UI phải giữ dữ liệu cũ nếu có, đồng thời hiển thị trạng thái mất kết nối.

### Bài 3 — lifecycle

Khi ignition chuyển OFF:

- dừng animation;
- hủy subscription không cần;
- lưu state mới;
- không gọi điều khiển cabin.

### Bài 4 — error recovery

Mô phỏng:

- Binder service chết;
- HAL reconnect;
- property không được hỗ trợ;
- callback đến chậm;
- quyền truy cập bị từ chối.

Mỗi trường hợp cần một trạng thái UI rõ ràng.

## 10. Debug bằng ADB

```bash
# Xem log app và framework
adb logcat | grep -E "VHAL|CarService|CarProperty|com.edu.nihongo"

# Danh sách process
adb shell ps -A | grep -E "system_server|car|com.edu.nihongo"

# Trạng thái service/activity
adb shell dumpsys activity com.edu.nihongo
adb shell dumpsys package com.edu.nihongo

# Kiểm tra package, version và permission
adb shell pm list packages | grep nihongo
adb shell pm dump com.edu.nihongo
adb shell dumpsys package com.edu.nihongo | grep -A3 permission
```

Trong phòng lab, luôn ghi:

- Android/API level;
- build fingerprint;
- property ID;
- areaId;
- timestamp;
- trạng thái ignition/gear;
- logcat và bugreport.

## 11. Câu hỏi phỏng vấn mẫu

### AAOS khác Android phone?

AAOS chạy trên head unit và có integration với vehicle system. Nó cần xử lý ignition, vehicle state, permission, HAL, safety và hạ tầng theo từng OEM. App phone chủ yếu xử lý lifecycle Activity, mạng, notification và Play Store.

### VHAL làm gì?

VHAL chuẩn hóa dữ liệu xe thành vehicle properties và kết nối framework với HAL. Property có thể là speed, ignition, HVAC hoặc EV battery. VHAL không tự biết toàn bộ logic CAN; nó phụ thuộc phần implementation của OEM.

### Binder liên quan gì?

Binder giao tiếp giữa process. App gọi `CarService` hoặc vehicle service qua API/AIDL; service kiểm quyền, gọi VHAL; kết quả quay lại Binder callback hoặc Flow.

### Làm sao app không crash khi service chết?

Xử lý `DeadObjectException`/remote exception, `linkToDeath`, reconnect, đánh dấu service unavailable và không giữ stale callback mà không timestamp.

### Làm sao test automotive app?

Tách interface, dùng fake repository, test state mapping và lifecycle. Dùng mock property trong local unit test và Android Automotive emulator trong instrumented test. Test behavior nguy hiểm còn cần hardware/lab/OEM process.

### App không nên làm trên xe?

Không chặn view bằng điều khiển không an toàn khi lái, không dùng video/text phức tạp sai quy tắc OEM, không giả định property luôn có hoặc giá trị hợp lệ, không bỏ qua permission và không poll liên tục.

## 12. Checklist trước phỏng vấn

- [ ] Tôi có thể vẽ luồng ECU → bus → HAL → VHAL → framework → app.
- [ ] Tôi phân biệt được AAOS, Android Auto và AOSP.
- [ ] Tôi giải thích được Binder/AIDL, Stub/Proxy và `oneway`.
- [ ] Tôi viết được repository interface với Flow/fake.
- [ ] Tôi biết unit test khác instrumented test/xe thật.
- [ ] Tôi xử lý được stale, disconnected và permission denied.
- [ ] Tôi biết app và HAL nên đặt trách nhiệm ở đâu.
- [ ] Tôi có demo Automotive Lab để chia sẻ trong buổi phỏng vấn.
- [ ] Tôi không bịa rằng đã có kinh nghiệm CAN/ECU/AOSP nếu chưa từng làm thật.

**Câu trả lời trung thực mẫu:**

> Tôi chưa làm production với CAN bus hoặc OEM vehicle HAL. Tôi đã làm Kotlin/Jetpack Compose, Room, Retrofit, Hilt, Binder/AIDL và offline-first. Hiện tôi đang thực hành Automotive bằng mock VHAL trong app và đang tìm hiểu AAOS, CarService, VHAL, SELinux và lifecycle xe. Tôi có thể đóng góp từ nền tảng Android và học nhanh lớp framework automotive.

## 13. Đi tiếp

- Ôn kiến thức nền: [learn-android-fundamentals.md](./learn-android-fundamentals.md)
- Học framework: [learn-android-framework.md](./learn-android-framework.md)
- Ôn câu hỏi: [interview-android.md](./interview-android.md)
- Xem lab code: [AutomotiveLabScreen.kt](../apps/nihongo-android/app/src/main/java/com/edu/nihongo/presentation/automotive/AutomotiveLabScreen.kt)
