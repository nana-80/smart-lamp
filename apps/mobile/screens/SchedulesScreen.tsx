import React, { useState, useEffect, useCallback } from "react"
import {
  Box,
  Text,
  VStack,
  HStack,
  ScrollView,
  Pressable,
  Button,
  Modal,
  Input,
  Select,
  Switch,
  useToast,
  Fab,
  Spinner,
  Badge,
  CheckIcon,
  ChevronDownIcon,
} from "native-base"
import { TextInput } from "react-native"
import { Plus, Clock, Trash2, Edit } from "lucide-react-native"
import { LinearGradient } from "expo-linear-gradient"
import { useLocalSearchParams } from "expo-router"
import { useFocusEffect } from "@react-navigation/native"
import { colors } from "../theme"
import api from "../services/api"
import { useSchedules } from "../context/SchedulesContext"
import { useDevices } from "../context/DevicesContext"
import { useRooms } from "../context/RoomsContext"
import { Schedule as ScheduleType, Device, SchedulePayload } from "../types"

// --- constants
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const BRIGHTNESS_OPTIONS = [10, 25, 50, 75, 100]
const PRESET_COLORS = [
  "#FFD7A6", "#FFB86B", "#FF6B6B", "#FF5CAA",
  "#A78BFA", "#5EA9FF", "#6BFFEA", "#00FF00",
]

const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`)

// Generate hour options (01-12)
const HOUR_OPTIONS = Array.from({ length: 12 }, (_, i) => {
  const hour = i + 1
  return { label: pad(hour), value: hour }
})

// Generate minute options (00-55 in 5-minute intervals)
const MINUTE_OPTIONS = Array.from({ length: 60 }, (_, i) => {
  const minute = i
  return { label: pad(minute), value: minute }
})

function timeStringToMinutes(t: string) {
  if (!t || t.length < 4) return -1
  const parts = t.split(":")
  const h = parseInt(parts[0], 10)
  const m = parseInt(parts[1].replace(/\s*(AM|PM)$/i, ""), 10)
  if (Number.isNaN(h) || Number.isNaN(m)) return -1
  return h * 60 + m
}

function convertTo24(hour12: number, minute: number, ampm: "AM" | "PM") {
  let h = hour12
  
  if (ampm === "AM") {
    h = hour12 === 12 ? 0 : hour12
  } else {
    h = hour12 === 12 ? 12 : hour12 + 12
  }
  
  return `${pad(h)}:${pad(minute)}`
}

export default function SchedulesScreenA() {
  const { lamp: prefillLampId } = useLocalSearchParams()
  const [showModal, setShowModal] = useState(false)
  const [editingSchedule, setEditingSchedule] = useState<ScheduleType | null>(null)

  const [name, setName] = useState("")
  const [targetType, setTargetType] = useState<"lamp" | "room">("lamp")
  const [targetId, setTargetId] = useState("")
  const [timeInHour, setTimeInHour] = useState<number>(7)
  const [timeInMinute, setTimeInMinute] = useState<number>(0)
  const [timeInAmpm, setTimeInAmpm] = useState<"AM" | "PM">("AM")
  const [timeOutHour, setTimeOutHour] = useState<number>(7)
  const [timeOutMinute, setTimeOutMinute] = useState<number>(0)
  const [timeOutAmpm, setTimeOutAmpm] = useState<"AM" | "PM">("AM")
  const [disableTimeOut, setDisableTimeOut] = useState(false)
  const [repeatDays, setRepeatDays] = useState<boolean[]>([false, true, true, true, true, true, false])
  const [brightness, setBrightness] = useState<number>(50)
  const [color, setColor] = useState<string>("#FFD7A6")
  const [active, setActive] = useState(true)

  const toast = useToast()
  const schedulesCtx = useSchedules()
  const devicesCtx = useDevices()
  const roomsCtx = useRooms()

  const { schedules, refreshSchedules } = schedulesCtx
  const { lamps } = devicesCtx
  const { rooms } = roomsCtx

  useEffect(() => {
    console.log("📋 Current schedules:", schedules)
  }, [schedules])

  useFocusEffect(
    useCallback(() => {
      refreshSchedules().catch(console.warn)
      if (prefillLampId && typeof prefillLampId === "string") {
        setTargetType("lamp")
        setTargetId(prefillLampId)
      }
    }, [prefillLampId])
  )

  const resetForm = () => {
    setEditingSchedule(null)
    setName("")
    setTargetType("lamp")
    setTargetId(prefillLampId && typeof prefillLampId === "string" ? prefillLampId : "")
    setTimeInHour(7); setTimeInMinute(0); setTimeInAmpm("AM")
    setTimeOutHour(7); setTimeOutMinute(0); setTimeOutAmpm("AM")
    setDisableTimeOut(false)
    setRepeatDays([false, true, true, true, true, true, false])
    setBrightness(50)
    setColor("#FFD7A6")
    setActive(true)
  }

  const validateTimeInputs = () => {
    if (timeInHour < 1 || timeInHour > 12) return "Hour must be between 1 and 12"
    if (timeInMinute < 0 || timeInMinute > 59) return "Minute must be between 0 and 59"
    if (!disableTimeOut) {
      if (timeOutHour < 1 || timeOutHour > 12) return "Hour must be between 1 and 12"
      if (timeOutMinute < 0 || timeOutMinute > 59) return "Minute must be between 0 and 59"
    }
    return null
  }

  const openForAdd = () => {
    resetForm()
    setShowModal(true)
  }

  const openForEdit = (s: ScheduleType) => {
    setEditingSchedule(s)
    setName(s.name || "")
    setTargetType((s.targetType as "lamp" | "room") || "lamp")
    setTargetId(s.targetId || "")
    
    // Parse timeIn (24h to 12h)
    if (s.timeIn) {
      const [hStr, mStr] = s.timeIn.split(":")
      let h = parseInt(hStr, 10)
      const m = parseInt(mStr, 10)
      let h12 = h % 12
      if (h12 === 0) h12 = 12
      const ampm = h < 12 ? "AM" : "PM"
      setTimeInHour(h12)
      setTimeInMinute(m)
      setTimeInAmpm(ampm)
    } else {
      setTimeInHour(7); setTimeInMinute(0); setTimeInAmpm("AM")
    }
    
    // Parse timeOut (24h to 12h)
    if (s.timeOut) {
      const [hStr, mStr] = s.timeOut.split(":")
      let h = parseInt(hStr, 10)
      const m = parseInt(mStr, 10)
      let h12 = h % 12
      if (h12 === 0) h12 = 12
      const ampm = h < 12 ? "AM" : "PM"
      setTimeOutHour(h12)
      setTimeOutMinute(m)
      setTimeOutAmpm(ampm)
    } else {
      setTimeOutHour(7); setTimeOutMinute(0); setTimeOutAmpm("AM")
    }
    
    setDisableTimeOut(!!s.disableTimeOut)
    setRepeatDays(Array.isArray(s.repeatDays) ? s.repeatDays : [false, true, true, true, true, true, false])
    setBrightness(s.brightness ?? 50)
    setColor(s.color || "#FFD7A6")
    setActive(s.active ?? true)
    setShowModal(true)
  }

  const validateAndPayload = () => {
    if (!name.trim()) return { ok: false, reason: "Enter a name" }
    if (!targetId) return { ok: false, reason: "Select target" }

    const timeIn = convertTo24(timeInHour, timeInMinute, timeInAmpm)
    const timeOut = disableTimeOut ? "" : convertTo24(timeOutHour, timeOutMinute, timeOutAmpm)

    const startMin = timeStringToMinutes(timeIn)
    const endMin = disableTimeOut ? -1 : timeStringToMinutes(timeOut)
    if (startMin < 0) return { ok: false, reason: "Invalid Time In" }
    if (!disableTimeOut && endMin < 0) return { ok: false, reason: "Invalid Time Out" }
    if (!disableTimeOut && startMin === endMin) return { ok: false, reason: "Start and end cannot be same" }

    const rd = [...repeatDays]
    while (rd.length < 7) rd.push(false)
    rd.length = 7

    const payload: SchedulePayload = {
      id: editingSchedule?.id,
      name: name.trim(),
      targetType,
      targetId,
      timeIn,
      timeOut,
      disableTimeOut,
      repeatDays: rd,
      brightness,
      color,
      active,
    }
    return { ok: true, payload }
  }

  const handleSave = async () => {
    console.log("💾 Saving schedule...")
    const timeError = validateTimeInputs()
    if (timeError) {
      console.log("❌ Time validation failed:", timeError)
      toast.show({ description: timeError, duration: 3000 })
      return
    }
    
    const v = validateAndPayload()
    if (!v.ok || !v.payload) {
      console.log("❌ Payload validation failed:", v.reason)
      toast.show({ description: v.reason, duration: 3000 })
      return
    }
    
    console.log("📤 Sending payload:", v.payload)
    try {
      if (editingSchedule) {
        await api.updateSchedule(v.payload)
        toast.show({ description: "Schedule updated", duration: 2000 })
      } else {
        await api.addSchedule(v.payload)
        toast.show({ description: "Schedule created", duration: 2000 })
      }
      await refreshSchedules()
      setShowModal(false)
    } catch (err) {
      console.error("❌ Save schedule error:", err)
      toast.show({ description: "Failed to save schedule", duration: 3000 })
    }
  }

  const handleDelete = async (id?: string) => {
    if (!id) return
    try {
      await api.deleteSchedule(id)
      await refreshSchedules()
      toast.show({ description: "Schedule deleted", duration: 2000 })
    } catch (err) {
      console.error("❌ Delete schedule error:", err)
      toast.show({ description: "Failed to delete", duration: 3000 })
    }
  }

  const toggleSchedule = async (id: string, next: boolean) => {
    try {
      await api.toggleSchedule(id, next)
      await refreshSchedules()
    } catch (err) {
      console.error("❌ Toggle schedule error:", err)
      toast.show({ description: "Failed to toggle", duration: 2000 })
    }
  }

  // ✅ SIMPLE: Just set the color - backend will handle effect stopping
  const handleScheduleColorChange = (selectedColor: string) => {
    setColor(selectedColor);
  };

  const getTargetName = (s: ScheduleType) => {
    if (s.targetType === "lamp") {
      const l = lamps.find((x) => x.id === s.targetId)
      return l?.name || "Unknown Lamp"
    } else {
      const r = rooms.find((x: any) => x.id === s.targetId)
      return r?.name || "Unknown Room"
    }
  }

  return (
    <LinearGradient colors={[colors.background.start, colors.background.end]} style={{ flex: 1 }}>
      <ScrollView flex={1} px={6} py={12}>
        <VStack space={6}>
          <Text fontSize="3xl" fontWeight="bold" color="white">Schedules</Text>

          {(!schedules || schedules.length === 0) ? (
            <Box bg={colors.card} rounded="2xl" p={8} alignItems="center" borderWidth={1} borderColor="gray.700">
              <Clock size={48} color="gray.600" />
              <Text color="gray.400" mt={4} textAlign="center">No schedules created</Text>
            </Box>
          ) : (
            <VStack space={3}>
              {schedules.map((s) => (
                <Box bg={colors.card} rounded="2xl" p={4} borderWidth={1} borderColor={s.active ? colors.neon.primary : "gray.700"} key={s.id}>
                  <HStack justifyContent="space-between" alignItems="center" mb={2}>
                    <VStack flex={1}>
                      <Text color="white" fontSize="lg" fontWeight="bold">{s.name}</Text>
                      <Text color="gray.400" fontSize="xs">{getTargetName(s)}</Text>
                      <HStack space={2} mt={2} alignItems="center">
                        <Badge bg={colors.card} borderColor="gray.600" _text={{ color: "gray.400" }}>
                          {s.timeIn} {s.disableTimeOut ? "" : `→ ${s.timeOut}`}
                        </Badge>
                        <Badge bg={colors.card} borderColor="gray.600" _text={{ color: "gray.400" }}>
                          {s.repeatDays?.some(Boolean) ? DAYS.filter((_, i) => s.repeatDays[i]).join(", ") : "No repeat"}
                        </Badge>
                        <Pressable rounded="full" width={4} height={4} bg={s.color || "#FFD7A6"} />
                      </HStack>
                    </VStack>

                    <VStack space={2} alignItems="flex-end">
                      <Switch isChecked={!!s.active} onToggle={(v) => toggleSchedule(s.id!, v)} colorScheme="primary" />
                      <HStack space={2}>
                        <Pressable onPress={() => openForEdit(s)} bg={colors.cardActive} p={2} rounded="lg">
                          <Edit color="white" />
                        </Pressable>
                        <Pressable onPress={() => handleDelete(s.id!)} bg={colors.cardActive} p={2} rounded="lg">
                          <Trash2 color={colors.neon.pink} />
                        </Pressable>
                      </HStack>
                    </VStack>
                  </HStack>
                </Box>
              ))}
            </VStack>
          )}
        </VStack>
      </ScrollView>

      {/* ✅ Enhanced FAB Styling */}
      <Fab
        onPress={openForAdd}
        bg={colors.neon.primary}
        _pressed={{
          bg: colors.neon.blue
        }}
        _hover={{
          bg: colors.neon.primary
        }}
        shadow={6}
        icon={<Plus size={24} color="black" />}
        placement="bottom-right"
        mb={20}
        renderInPortal={false}
        size="lg"
        borderRadius="full"
      />

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} size="full">
        <Modal.Content bg={colors.background.end} maxWidth="95%" maxHeight="90%">
          <Modal.CloseButton />
          <Modal.Header bg={colors.background.end} borderBottomWidth={0}>
            <Text color="white" fontSize="xl" fontWeight="bold">{editingSchedule ? "Edit Schedule" : "New Schedule"}</Text>
          </Modal.Header>

          <Modal.Body>
            <ScrollView>
              <VStack space={4}>
                {/* ✅ Schedule Name - Using React Native TextInput */}
                <Box>
                  <Text color="white" mb={2}>Name</Text>
                  <Box bg={colors.card} borderRadius="md" borderWidth={1} borderColor={colors.neon.primary}>
                    <TextInput
                      value={name}
                      onChangeText={setName}
                      placeholder="Morning wake"
                      placeholderTextColor="gray.500"
                      style={{
                        color: "white",
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        fontSize: 16,
                      }}
                    />
                  </Box>
                </Box>

                <Box>
                  <Text color="white" mb={2}>Target Type</Text>
                  <Select selectedValue={targetType} onValueChange={(v) => setTargetType(v as "lamp" | "room")} bg={colors.card} color="white" borderColor={colors.neon.primary}>
                    <Select.Item label="Lamp" value="lamp" />
                    <Select.Item label="Room" value="room" />
                  </Select>
                </Box>

                <Box>
                  <Text color="white" mb={2}>Target</Text>
                  <Select selectedValue={targetId} onValueChange={setTargetId} bg={colors.card} color="white" borderColor={colors.neon.primary}>
                    {targetType === "lamp"
                      ? lamps.map((l) => <Select.Item key={l.id} label={l.name} value={l.id} />)
                      : rooms.map((r: any) => <Select.Item key={r.id} label={r.name} value={r.id} />)}
                  </Select>
                </Box>

                <VStack space={3}>
                  {/* ✅ Time In - Dropdown Design */}
                  <Box flex={1}>
                    <Text color="white" mb={2}>Time In</Text>
                    <HStack space={2}>
                      {/* Hour Dropdown */}
                      <Box flex={1}>
                        <Select
                          selectedValue={String(timeInHour)}
                          onValueChange={(v) => setTimeInHour(Number(v))}
                          bg={colors.card}
                          color="white"
                          borderColor={colors.neon.primary}
                          dropdownIcon={<ChevronDownIcon color="white" mr={2} />}
                          _selectedItem={{
                            bg: colors.neon.primary,
                            endIcon: <CheckIcon size="4" color="black" />
                          }}
                          minHeight="9"
                          accessibilityLabel="Choose Hour"
                        >
                          {HOUR_OPTIONS.map((hour) => (
                            <Select.Item 
                              key={`hour-${hour.value}`} 
                              label={hour.label} 
                              value={String(hour.value)} 
                            />
                          ))}
                        </Select>
                      </Box>
                      
                      {/* Minute Dropdown */}
                      <Box flex={1}>
                        <Select
                          selectedValue={String(timeInMinute)}
                          onValueChange={(v) => setTimeInMinute(Number(v))}
                          bg={colors.card}
                          color="white"
                          borderColor={colors.neon.primary}
                          dropdownIcon={<ChevronDownIcon color="white" mr={2} />}
                          _selectedItem={{
                            bg: colors.neon.primary,
                            endIcon: <CheckIcon size="4" color="black" />
                          }}
                          minHeight="9"
                          accessibilityLabel="Choose Minute"
                        >
                          {MINUTE_OPTIONS.map((minute) => (
                            <Select.Item 
                              key={`minute-${minute.value}`} 
                              label={minute.label} 
                              value={String(minute.value)} 
                            />
                          ))}
                        </Select>
                      </Box>
                      
                      {/* AM/PM Dropdown */}
                      <Box flex={1}>
                        <Select 
                          selectedValue={timeInAmpm} 
                          onValueChange={(v) => setTimeInAmpm(v as "AM" | "PM")} 
                          bg={colors.card} 
                          color="white"
                          borderColor={colors.neon.primary}
                          dropdownIcon={<ChevronDownIcon color="white" mr={2} />}
                        >
                          <Select.Item label="AM" value="AM" />
                          <Select.Item label="PM" value="PM" />
                        </Select>
                      </Box>
                    </HStack>
                  </Box>

                  {/* ✅ Time Out - Dropdown Design */}
                  <Box flex={1}>
                    <Text color="white" mb={2}>Time Out</Text>
                    <HStack space={2}>
                      {/* Hour Dropdown */}
                      <Box flex={1}>
                        <Select
                          selectedValue={String(timeOutHour)}
                          onValueChange={(v) => setTimeOutHour(Number(v))}
                          bg={colors.card}
                          color="white"
                          borderColor={colors.neon.primary}
                          dropdownIcon={<ChevronDownIcon color="white" mr={2} />}
                          _selectedItem={{
                            bg: colors.neon.primary,
                            endIcon: <CheckIcon size="4" color="black" />
                          }}
                          minHeight="9"
                          accessibilityLabel="Choose Hour"
                          isDisabled={disableTimeOut}
                        >
                          {HOUR_OPTIONS.map((hour) => (
                            <Select.Item 
                              key={`hour-out-${hour.value}`} 
                              label={hour.label} 
                              value={String(hour.value)} 
                            />
                          ))}
                        </Select>
                      </Box>
                      
                      {/* Minute Dropdown */}
                      <Box flex={1}>
                        <Select
                          selectedValue={String(timeOutMinute)}
                          onValueChange={(v) => setTimeOutMinute(Number(v))}
                          bg={colors.card}
                          color="white"
                          borderColor={colors.neon.primary}
                          dropdownIcon={<ChevronDownIcon color="white" mr={2} />}
                          _selectedItem={{
                            bg: colors.neon.primary,
                            endIcon: <CheckIcon size="4" color="black" />
                          }}
                          minHeight="9"
                          accessibilityLabel="Choose Minute"
                          isDisabled={disableTimeOut}
                        >
                          {MINUTE_OPTIONS.map((minute) => (
                            <Select.Item 
                              key={`minute-out-${minute.value}`} 
                              label={minute.label} 
                              value={String(minute.value)} 
                            />
                          ))}
                        </Select>
                      </Box>
                      
                      {/* AM/PM Dropdown */}
                      <Box flex={1}>
                        <Select 
                          selectedValue={timeOutAmpm} 
                          onValueChange={(v) => setTimeOutAmpm(v as "AM" | "PM")} 
                          bg={colors.card} 
                          color="white"
                          borderColor={colors.neon.primary}
                          dropdownIcon={<ChevronDownIcon color="white" mr={2} />}
                          isDisabled={disableTimeOut}
                        >
                          <Select.Item label="AM" value="AM" />
                          <Select.Item label="PM" value="PM" />
                        </Select>
                      </Box>
                    </HStack>
                    <HStack alignItems="center" mt={2}>
                      <Switch isChecked={disableTimeOut} onToggle={setDisableTimeOut} mr={3} />
                      <Text color="gray.400">Disable Time Out</Text>
                    </HStack>
                  </Box>
                </VStack>

                <Box>
                  <Text color="white" mb={2}>Repeat Days</Text>
                  <HStack space={2} flexWrap="wrap">
                    {DAYS.map((d, i) => (
                      <Pressable key={d} onPress={() => {
                        const next = [...repeatDays]
                        next[i] = !next[i]
                        setRepeatDays(next)
                      }} bg={repeatDays[i] ? colors.neon.primary : colors.card} px={3} py={2} rounded="lg" mb={2}>
                        <Text color={repeatDays[i] ? "black" : "white"}>{d}</Text>
                      </Pressable>
                    ))}
                  </HStack>
                </Box>

                <Box>
                  <Text color="white" mb={2}>Brightness</Text>
                  <Select selectedValue={String(brightness)} onValueChange={(v) => setBrightness(Number(v))} bg={colors.card} color="white" borderColor={colors.neon.primary}>
                    {BRIGHTNESS_OPTIONS.map((b) => <Select.Item key={b} label={`${b}%`} value={`${b}`} />)}
                  </Select>
                </Box>

                <Box>
                  <Text color="white" mb={2}>Color</Text>
                  <HStack space={3} alignItems="center">
                    <HStack space={2}>
                      {PRESET_COLORS.map((c) => (
                        <Pressable 
                          key={c} 
                          onPress={() => handleScheduleColorChange(c)} // ✅ Simple color set
                          rounded="full" 
                          width={10} 
                          height={10} 
                          bg={c} 
                          borderWidth={color === c ? 3 : 0} 
                          borderColor={colors.neon.primary} 
                        />
                      ))}
                    </HStack>
                    <Text color="gray.400">{color}</Text>
                  </HStack>
                </Box>

                <HStack justifyContent="space-between" alignItems="center">
                  <Text color="white">Active</Text>
                  <Switch isChecked={active} onToggle={setActive} colorScheme="primary" />
                </HStack>
              </VStack>
            </ScrollView>
          </Modal.Body>

          <Modal.Footer bg={colors.background.end} borderTopWidth={0}>
            <Button flex={1} onPress={handleSave} bg={colors.neon.primary}>
              <Text color="black">Save Schedule</Text>
            </Button>
          </Modal.Footer>
        </Modal.Content>
      </Modal>
    </LinearGradient>
  )
}