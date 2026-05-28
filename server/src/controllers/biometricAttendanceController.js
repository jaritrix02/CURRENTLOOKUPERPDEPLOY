const crypto = require('crypto');
const net = require('net');
const { prisma } = require('../db');
const { writeAuditLog } = require('../utils/auditLogger');

const normalizeText = (value) => String(value || '').trim();
const normalizeCode = (value) => normalizeText(value).replace(/[-\s]/g, '').toUpperCase();
const normalizePunchType = (value) => {
  const clean = normalizeText(value).toUpperCase();
  if (['IN', 'CHECKIN', 'CHECK_IN', 'ENTRY'].includes(clean)) return 'IN';
  if (['OUT', 'CHECKOUT', 'CHECK_OUT', 'EXIT'].includes(clean)) return 'OUT';
  return 'AUTO';
};

const parsePunchTime = (value) => {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) {
    const error = new Error('Punch time invalid hai');
    error.statusCode = 400;
    throw error;
  }
  return date;
};

const attendanceDateFromPunch = (punchTime) => {
  const year = punchTime.getFullYear();
  const month = String(punchTime.getMonth() + 1).padStart(2, '0');
  const day = String(punchTime.getDate()).padStart(2, '0');
  return new Date(`${year}-${month}-${day}T00:00:00`);
};

const calculateStatus = (checkIn, checkOut) => {
  if (!checkIn) return 'ABSENT';
  if (!checkOut) return 'PRESENT';
  const hours = (checkOut - checkIn) / 3600000;
  if (hours >= 7.5) return 'PRESENT';
  if (hours >= 3.5) return 'HALF_DAY';
  return 'ABSENT';
};

const connectTcp = ({ ipAddress, port }) => new Promise((resolve) => {
  if (!ipAddress || !port) {
    resolve({ online: false, status: 'CONFIG_REQUIRED', message: 'Device IP and port required' });
    return;
  }

  const socket = new net.Socket();
  let settled = false;
  const done = (result) => {
    if (settled) return;
    settled = true;
    socket.destroy();
    resolve(result);
  };

  socket.setTimeout(2500);
  socket.once('connect', () => done({ online: true, status: 'ONLINE', message: `Connected to ${ipAddress}:${port}` }));
  socket.once('timeout', () => done({ online: false, status: 'OFFLINE', message: `Connection timeout at ${ipAddress}:${port}` }));
  socket.once('error', (error) => done({ online: false, status: 'OFFLINE', message: error.message }));
  socket.connect(Number(port), ipAddress);
});

const testDeviceConnection = async (device) => {
  if (String(device.deviceType || '').toUpperCase() === 'API_PUSH' && !device.ipAddress) {
    return { online: true, status: 'READY', message: 'API push device is ready to receive punches' };
  }
  return connectTcp(device);
};

const processRawLog = async (rawLog, user = null) => {
  const employee = await prisma.employee.findUnique({
    where: { biometricId: normalizeCode(rawLog.biometricId) },
    select: { id: true, employeeCode: true, name: true, isActive: true }
  });

  if (!employee) {
    return prisma.attendanceRawLog.update({
      where: { id: rawLog.id },
      data: { status: 'ERROR', message: `Biometric ID ${rawLog.biometricId} employee master me mapped nahi hai` }
    });
  }

  if (!employee.isActive) {
    return prisma.attendanceRawLog.update({
      where: { id: rawLog.id },
      data: { employeeId: employee.id, status: 'ERROR', message: `${employee.employeeCode} inactive hai` }
    });
  }

  const punchTime = new Date(rawLog.punchTime);
  const attendanceDate = attendanceDateFromPunch(punchTime);
  const punchType = normalizePunchType(rawLog.punchType);
  const existing = await prisma.attendance.findUnique({
    where: { employeeId_date: { employeeId: employee.id, date: attendanceDate } }
  });

  let checkIn = existing?.checkIn || null;
  let checkOut = existing?.checkOut || null;

  if (punchType === 'IN') {
    if (!checkIn || punchTime < checkIn) checkIn = punchTime;
  } else if (punchType === 'OUT') {
    if (!checkOut || punchTime > checkOut) checkOut = punchTime;
    if (!checkIn) checkIn = existing?.checkIn || punchTime;
  } else if (!checkIn || punchTime < checkIn) {
    checkIn = punchTime;
  } else if (!checkOut || punchTime > checkOut) {
    checkOut = punchTime;
  }

  const hoursWorked = checkIn && checkOut ? Math.max(0, (checkOut - checkIn) / 3600000) : null;
  const status = calculateStatus(checkIn, checkOut);

  const attendance = await prisma.attendance.upsert({
    where: { employeeId_date: { employeeId: employee.id, date: attendanceDate } },
    create: {
      employeeId: employee.id,
      date: attendanceDate,
      status,
      checkIn,
      checkOut,
      hoursWorked,
      source: 'BIOMETRIC',
      sourceDeviceId: rawLog.deviceId,
      sourceLogId: rawLog.id
    },
    update: {
      status,
      checkIn,
      checkOut,
      hoursWorked,
      source: 'BIOMETRIC',
      sourceDeviceId: rawLog.deviceId,
      sourceLogId: rawLog.id
    }
  });

  await prisma.attendanceRawLog.update({
    where: { id: rawLog.id },
    data: {
      employeeId: employee.id,
      status: 'SYNCED',
      message: 'Attendance updated',
      syncedAt: new Date()
    }
  });

  await writeAuditLog({
    module: 'Attendance',
    action: 'BIOMETRIC_SYNC',
    method: 'POST',
    route: '/api/biometric-attendance/sync-active',
    recordId: attendance.id,
    recordLabel: `${employee.employeeCode} - ${employee.name}`,
    summary: 'Biometric attendance synchronized',
    user,
    requestPayload: { rawLogId: rawLog.id, biometricId: rawLog.biometricId, punchTime: rawLog.punchTime },
    afterSnapshot: attendance
  });

  return attendance;
};

const getDevices = async (req, res) => {
  try {
    const devices = await prisma.attendanceDevice.findMany({
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { rawLogs: true } }
      }
    });
    res.json({ success: true, data: devices });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const saveDevice = async (req, res) => {
  try {
    const body = req.body || {};
    const data = {
      name: normalizeText(body.name),
      serialNumber: normalizeCode(body.serialNumber),
      deviceType: normalizeText(body.deviceType || 'GENERIC').toUpperCase(),
      ipAddress: normalizeText(body.ipAddress) || null,
      port: body.port ? Number(body.port) : null,
      location: normalizeText(body.location) || null,
      isActive: body.isActive !== false
    };

    if (!data.name || !data.serialNumber) {
      return res.status(400).json({ success: false, message: 'Device name and serial number required' });
    }

    const device = body.id
      ? await prisma.attendanceDevice.update({ where: { id: body.id }, data })
      : await prisma.attendanceDevice.create({
        data: { ...data, authToken: crypto.randomBytes(24).toString('hex') }
      });

    res.json({ success: true, data: device });
  } catch (error) {
    const message = error.code === 'P2002' ? 'Device serial number already exists' : error.message;
    res.status(500).json({ success: false, message });
  }
};

const deleteDevice = async (req, res) => {
  try {
    await prisma.attendanceDevice.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Device deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const testDevice = async (req, res) => {
  try {
    const device = await prisma.attendanceDevice.findUnique({ where: { id: req.params.id } });
    if (!device) return res.status(404).json({ success: false, message: 'Device not found' });
    const result = await testDeviceConnection(device);
    const updated = await prisma.attendanceDevice.update({
      where: { id: device.id },
      data: {
        lastStatus: result.status,
        lastMessage: result.message,
        lastSeenAt: result.online ? new Date() : device.lastSeenAt
      }
    });
    res.json({ success: true, data: { ...updated, connection: result } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const pushPunch = async (req, res) => {
  try {
    const token = req.get('x-device-token') || req.body?.authToken;
    const serialNumber = normalizeCode(req.body?.serialNumber || req.body?.deviceSerial);
    const where = token ? { authToken: token } : { serialNumber };
    const device = await prisma.attendanceDevice.findUnique({ where });
    if (!device || !device.isActive) {
      return res.status(401).json({ success: false, message: 'Device unauthorized or inactive' });
    }

    const biometricId = normalizeCode(req.body?.biometricId || req.body?.userId || req.body?.employeeDeviceId);
    if (!biometricId) return res.status(400).json({ success: false, message: 'Biometric ID required' });
    const punchTime = parsePunchTime(req.body?.punchTime || req.body?.time);
    const punchType = normalizePunchType(req.body?.punchType);

    const rawLog = await prisma.attendanceRawLog.upsert({
      where: {
        deviceId_biometricId_punchTime: {
          deviceId: device.id,
          biometricId,
          punchTime
        }
      },
      update: {},
      create: {
        deviceId: device.id,
        biometricId,
        punchTime,
        punchType,
        verifyMode: normalizeText(req.body?.verifyMode || req.body?.mode || 'UNKNOWN').toUpperCase(),
        rawPayload: JSON.stringify(req.body || {})
      }
    });

    const processed = await processRawLog(rawLog);
    await prisma.attendanceDevice.update({
      where: { id: device.id },
      data: { lastStatus: 'ONLINE', lastMessage: 'Last punch received', lastSeenAt: new Date(), lastSyncAt: new Date() }
    });

    req.app.get('io')?.emit('attendance:updated', { biometric: true, deviceId: device.id });
    res.status(201).json({ success: true, data: processed });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

const syncActiveDevices = async (req, res) => {
  try {
    const devices = await prisma.attendanceDevice.findMany({ where: { isActive: true } });
    const results = [];
    let processed = 0;

    for (const device of devices) {
      const connection = await testDeviceConnection(device);
      const pendingLogs = await prisma.attendanceRawLog.findMany({
        where: { deviceId: device.id, status: 'PENDING' },
        orderBy: { punchTime: 'asc' }
      });

      let deviceProcessed = 0;
      for (const rawLog of pendingLogs) {
        await processRawLog(rawLog, req.user);
        processed += 1;
        deviceProcessed += 1;
      }

      await prisma.attendanceDevice.update({
        where: { id: device.id },
        data: {
          lastStatus: connection.status,
          lastMessage: pendingLogs.length
            ? `${deviceProcessed} pending punch log(s) processed`
            : connection.message,
          lastSeenAt: connection.online ? new Date() : device.lastSeenAt,
          lastSyncAt: new Date()
        }
      });

      results.push({
        id: device.id,
        name: device.name,
        serialNumber: device.serialNumber,
        status: connection.status,
        message: pendingLogs.length ? `${deviceProcessed} log(s) processed` : connection.message
      });
    }

    req.app.get('io')?.emit('attendance:updated', { biometricSync: true });
    res.json({ success: true, message: `${processed} biometric punch log(s) synchronized`, data: results });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const getRawLogs = async (req, res) => {
  try {
    const logs = await prisma.attendanceRawLog.findMany({
      take: 500,
      orderBy: { punchTime: 'desc' },
      include: {
        device: { select: { name: true, serialNumber: true } },
        employee: { select: { employeeCode: true, name: true, department: true } }
      }
    });
    res.json({ success: true, data: logs });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getDevices,
  saveDevice,
  deleteDevice,
  testDevice,
  pushPunch,
  syncActiveDevices,
  getRawLogs
};
