package com.edu.nihongo.presentation.automotive

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.edu.nihongo.presentation.common.BackScaffold

enum class IgnitionState(val label: String) {
    OFF("OFF"),
    ACCESSORY("ACC"),
    ON("ON"),
    START("START"),
}

data class VehicleState(
    val ignition: IgnitionState = IgnitionState.ON,
    val speedKph: Int = 42,
    val batteryPercent: Int = 78,
    val cabinTemperatureC: Int = 22,
    val headlightsOn: Boolean = true,
)

fun clampTemperature(value: Int): Int = value.coerceIn(16, 30)

fun ignitionAfterTurn(current: IgnitionState): IgnitionState = when (current) {
    IgnitionState.OFF -> IgnitionState.ACCESSORY
    IgnitionState.ACCESSORY -> IgnitionState.ON
    IgnitionState.ON -> IgnitionState.OFF
    IgnitionState.START -> IgnitionState.ON
}

private data class InterviewQuestion(val question: String, val answer: String)

private val interviewQuestions = listOf(
    InterviewQuestion(
        "AAOS khác Android phone như thế nào?",
        "AAOS chạy trên thiết bị cố định trong xe, có lifecycle theo trạng thái xe và kết nối dữ liệu qua CarService/VHAL. App phone thường tập trung vào Play Store, Activity và mạng di động.",
    ),
    InterviewQuestion(
        "VHAL là gì?",
        "Vehicle Hardware Abstraction Layer trừu tượng hóa các property của xe như tốc độ, pin, đèn, nhiệt độ và điều khiển việc giao tiếp với HAL/ECU.",
    ),
    InterviewQuestion(
        "Binder và AIDL dùng để làm gì?",
        "Binder là IPC framework của Android; AIDL mô tả interface cho binder IPC. Hệ thống dùng chúng để chia progress, service và quyền truy cập giữa các process.",
    ),
    InterviewQuestion(
        "CarService và VehiclePropertyManager khác nhau thế nào?",
        "CarService cung cấp API cấp cao theo từng domain xe; VehiclePropertyManager/Vehicle HAL truy cập vehicle property ở mức thấp hơn.",
    ),
    InterviewQuestion(
        "App automotive cần xử lý lifecycle thế nào?",
        "Theo dõi ignition, foreground/background, screen state, suspend/restore và tránh thao tác nguy hiểm khi lái. Dữ liệu phải được lấy lại hoặc subscribe lại khi state thay đổi.",
    ),
    InterviewQuestion(
        "Cách debug issue trên head unit?",
        "Phân loại Android framework, app, Binder/HAL/CAN. Thu logcat với syscall, use adb, dumpsys activity/battery/car_service, bugreport và log theo property ID hoặc timestamp.",
    ),
    InterviewQuestion(
        "App nên subscribe hay poll property?",
        "Ưu tiên subscribe sự kiện/rate hợp lý để giảm pin và xử lý nới lỏng. Poll chỉ dùng khi không có callback hoặc requirement thực tế phù hợp.",
    ),
    InterviewQuestion(
        "Android framework và app mình nên đặt trách nhiệm ở đâu?",
        "App UI/ViewModel xử lý state và UX. Repository/HAL adapter xử lý lấy dữ liệu. Framework/service quản lý IPC, quyền, vehicle property và bảo vệ dữ liệu.",
    ),
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AutomotiveLabScreen(onBack: () -> Unit) {
    var tab by remember { mutableStateOf(0) }
    var vehicle by remember { mutableStateOf(VehicleState()) }
    var selectedQuestion by remember { mutableStateOf<Int?>(null) }

    BackScaffold(title = "Android Automotive Lab", onBack = onBack) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                listOf("Vehicle", "Kiến trúc", "Phỏng vấn").forEachIndexed { index, label ->
                    FilterChip(
                        selected = tab == index,
                        onClick = { tab = index },
                        label = { Text(label) },
                    )
                }
            }

            when (tab) {
                0 -> VehicleDashboard(
                    vehicle = vehicle,
                    onVehicleChange = { vehicle = it },
                )
                1 -> ArchitectureGuide()
                else -> InterviewGuide(
                    selectedQuestion = selectedQuestion,
                    onSelectedQuestion = { selectedQuestion = it },
                )
            }
        }
    }
}

@Composable
private fun VehicleDashboard(
    vehicle: VehicleState,
    onVehicleChange: (VehicleState) -> Unit,
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Mô phỏng Vehicle HAL", style = MaterialTheme.typography.titleMedium)
                    Text("Trạng thái ignition: ${vehicle.ignition.label}")
                    Text("Tốc độ: ${vehicle.speedKph} km/h")
                    Text("EV battery: ${vehicle.batteryPercent}%")
                    Text("Đèn: ${if (vehicle.headlightsOn) "BẬT" else "TẮT"}")
                    TextButton(
                        onClick = {
                            val ignition = ignitionAfterTurn(vehicle.ignition)
                            onVehicleChange(
                                vehicle.copy(
                                    ignition = ignition,
                                    speedKph = if (ignition == IgnitionState.OFF) 0 else vehicle.speedKph,
                                ),
                            )
                        },
                    ) { Text("Chuyển ignition") }
                }
            }
        }
        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Cabin climate", style = MaterialTheme.typography.titleMedium)
                    Text("${vehicle.cabinTemperatureC} °C")
                    Slider(
                        value = vehicle.cabinTemperatureC.toFloat(),
                        onValueChange = {
                            onVehicleChange(
                                vehicle.copy(cabinTemperatureC = clampTemperature(it.toInt())),
                            )
                        },
                        valueRange = 16f..30f,
                        steps = 13,
                    )
                    TextButton(
                        onClick = { onVehicleChange(vehicle.copy(headlightsOn = !vehicle.headlightsOn)) },
                    ) { Text(if (vehicle.headlightsOn) "Tắt đèn" else "Bật đèn") }
                }
            }
        }
        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Dữ liệu demo", style = MaterialTheme.typography.titleMedium)
                    Text("Các property này mô phỏng VHAL response:")
                    Text("• VEHICLE_PROPERTY_SPEED")
                    Text("• HVAC_TEMPERATURE_SET")
                    Text("• HEADLIGHT_STATE")
                    Text("• EV_BATTERY_LEVEL")
                    Text("• IGNITION_STATE")
                }
            }
        }
    }
}

@Composable
private fun ArchitectureGuide() {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Luồng dữ liệu", style = MaterialTheme.typography.titleMedium)
                    Text("Vehicle ECU")
                    Text("  ↓ CAN / LIN / Ethernet")
                    Text("Vehicle HAL")
                    Text("  ↓ VHAL property")
                    Text("Android framework / CarService")
                    Text("  ↓ Binder / AIDL")
                    Text("Vehicle repository")
                    Text("  ↓ State / Flow")
                    Text("Compose UI")
                }
            }
        }
        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Thiết kế app đề xuất", style = MaterialTheme.typography.titleMedium)
                    Text("1. UI chỉ gọi domain use case.")
                    Text("2. Repository subscribe hoặc đọc vehicle property.")
                    Text("3. HAL adapter ánh xạ property ID sang model.")
                    Text("4. ViewModel giữ state theo lifecycle.")
                    Text("5. Mock repository giúp test không cần xe thật.")
                    Text("6. Permission/privilege kiểm tra ở framework và HAL.")
                }
            }
        }
        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Các chủ đề nên học tiếp", style = MaterialTheme.typography.titleMedium)
                    Text("AAOS, Android Automotive emulator, VHAL, CarManager, Binder/AIDL, SELinux, system service, HIDL/aidl HAL, CAN/LIN và automotive testing.")
                }
            }
        }
    }
}

@Composable
private fun InterviewGuide(
    selectedQuestion: Int?,
    onSelectedQuestion: (Int?) -> Unit,
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("Cách trả lời", style = MaterialTheme.typography.titleMedium)
                    Text("Nêu kiến trúc → vai trò từng lớp → ví dụ code/UI → trade-off → cách test và debug.")
                }
            }
        }
        items(interviewQuestions.indices.toList()) { index ->
            val item = interviewQuestions[index]
            val expanded = selectedQuestion == index
            Card(
                modifier = Modifier.fillMaxWidth(),
                onClick = { onSelectedQuestion(if (expanded) null else index) },
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(item.question, style = MaterialTheme.typography.titleSmall)
                    Text(if (expanded) item.answer else "Nhấn để xem gợi ý trả lời")
                }
            }
        }
    }
}
