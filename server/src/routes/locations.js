const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { protect, adminOnly } = require('../middleware/auth');
const prisma = new PrismaClient();

router.use(protect);

const cleanText = (value) => String(value || '').trim();
const mapKey = (value) => cleanText(value)
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim();
const codeKey = (value) => cleanText(value).toUpperCase();

const topEntries = (map, limit = 10) => [...map.entries()]
  .sort((a, b) => b[1] - a[1])
  .slice(0, limit)
  .map(([name, count]) => ({ name, count }));

const buildCountryMaps = (countries) => {
  const byName = new Map();
  const byCode = new Map();
  for (const country of countries) {
    const nameKey = mapKey(country.name);
    const code = codeKey(country.code);
    if (nameKey && !byName.has(nameKey)) byName.set(nameKey, country.id);
    if (code && !byCode.has(code)) byCode.set(code, country.id);
  }
  return { byName, byCode };
};

// Countries
router.get('/countries', async (req, res) => {
  try {
    const d = await prisma.country.findMany({ orderBy: { name: 'asc' } });
    res.json({ success: true, data: d });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

router.post('/countries', adminOnly, async (req, res) => {
  try {
    const d = await prisma.country.create({
      data: {
        name: cleanText(req.body.name || req.body.countryName || req.body['Country Name']),
        code: cleanText(req.body.code || req.body.countryCode || req.body['Country Code']) || null
      }
    });
    res.status(201).json({ success: true, data: d });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

router.put('/countries/:id', adminOnly, async (req, res) => {
  try {
    const d = await prisma.country.update({
      where: { id: req.params.id },
      data: {
        name: cleanText(req.body.name || req.body.countryName || req.body['Country Name']),
        code: cleanText(req.body.code || req.body.countryCode || req.body['Country Code']) || null
      }
    });
    res.json({ success: true, data: d });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

router.delete('/countries/:id', adminOnly, async (req, res) => {
  try {
    const stateCount = await prisma.state.count({ where: { countryId: req.params.id } });
    if (stateCount > 0) {
      return res.status(409).json({
        success: false,
        message: `Country delete blocked. Pehle is country ki ${stateCount} state record(s) delete karein.`
      });
    }

    await prisma.country.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Deleted' });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

// States
router.get('/states', async (req, res) => {
  try {
    const d = await prisma.state.findMany({ include: { country: true }, orderBy: { name: 'asc' } });
    res.json({ success: true, data: d });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

router.post('/states', adminOnly, async (req, res) => {
  try {
    const d = await prisma.state.create({
      data: {
        name: cleanText(req.body.name || req.body.stateName || req.body['State Name']),
        code: cleanText(req.body.code || req.body.stateCode || req.body['State Code']) || null,
        countryId: req.body.countryId
      }
    });
    res.status(201).json({ success: true, data: d });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

router.put('/states/:id', adminOnly, async (req, res) => {
  try {
    const d = await prisma.state.update({
      where: { id: req.params.id },
      data: {
        name: cleanText(req.body.name || req.body.stateName || req.body['State Name']),
        code: cleanText(req.body.code || req.body.stateCode || req.body['State Code']) || null,
        countryId: req.body.countryId
      }
    });
    res.json({ success: true, data: d });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

router.delete('/states/:id', adminOnly, async (req, res) => {
  try {
    const cityCount = await prisma.city.count({ where: { stateId: req.params.id } });
    if (cityCount > 0) {
      return res.status(409).json({
        success: false,
        message: `State delete blocked. Pehle is state ki ${cityCount} city record(s) delete karein.`
      });
    }

    await prisma.state.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Deleted' });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

// Cities
const listCities = async (input, res) => {
  try {
    const {
      all,
      page,
      pageSize,
      search = '',
      stateIds = '',
      countryIds = '',
      cityIds = '',
      excludeCityIds = '',
      minimal,
      sortKey = 'name',
      sortDirection = 'asc'
    } = input || {};

    const splitIds = (value) => Array.isArray(value)
      ? value.map(item => String(item || '').trim()).filter(Boolean)
      : String(value || '').split(',').map(item => item.trim()).filter(Boolean);
    const stateIdList = splitIds(stateIds);
    const countryIdList = splitIds(countryIds);
    const cityIdList = splitIds(cityIds);
    const excludeCityIdList = splitIds(excludeCityIds);
    const trimmedSearch = String(search || '').trim();
    const direction = sortDirection === 'desc' ? 'desc' : 'asc';

    const filters = [];
    if (cityIdList.length) filters.push({ id: { in: cityIdList } });
    if (excludeCityIdList.length) filters.push({ NOT: { id: { in: excludeCityIdList } } });
    if (stateIdList.length) filters.push({ stateId: { in: stateIdList } });
    if (countryIdList.length) filters.push({ state: { countryId: { in: countryIdList } } });
    if (trimmedSearch) {
      filters.push({
        OR: [
          { name: { contains: trimmedSearch, mode: 'insensitive' } },
          { pinCode: { contains: trimmedSearch, mode: 'insensitive' } },
          { state: { name: { contains: trimmedSearch, mode: 'insensitive' } } },
          { state: { country: { name: { contains: trimmedSearch, mode: 'insensitive' } } } }
        ]
      });
    }

    const where = filters.length ? { AND: filters } : {};
    const orderBy = sortKey === 'state.name'
      ? { state: { name: direction } }
      : sortKey === 'state.country.name'
        ? { state: { country: { name: direction } } }
        : sortKey === 'pinCode'
          ? { pinCode: direction }
          : { name: direction };

    const relationShape = minimal === 'true'
      ? {
          select: {
            id: true,
            name: true,
            pinCode: true,
            stateId: true,
            state: {
              select: {
                id: true,
                name: true,
                country: { select: { id: true, name: true } }
              }
            }
          }
        }
      : { include: { state: { include: { country: true } } } };
    const shouldPaginate = page || pageSize;

    if (!shouldPaginate || all === 'true' || all === true) {
      const d = await prisma.city.findMany({ where, ...relationShape, orderBy });
      return res.json({ success: true, data: d });
    }

    const take = Math.min(Math.max(parseInt(pageSize, 10) || 50, 1), 200);
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (currentPage - 1) * take;
    const [totalRecords, data] = await prisma.$transaction([
      prisma.city.count({ where }),
      prisma.city.findMany({ where, ...relationShape, orderBy, skip, take })
    ]);

    res.json({
      success: true,
      data,
      meta: {
        page: currentPage,
        pageSize: take,
        totalRecords,
        totalPages: Math.max(1, Math.ceil(totalRecords / take))
      }
    });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

router.get('/cities', async (req, res) => listCities(req.query, res));
router.post('/cities/search', async (req, res) => listCities(req.body, res));

router.post('/cities', adminOnly, async (req, res) => {
  try {
    const name = cleanText(req.body.name || req.body.cityName || req.body['City Name']);
    const stateId = req.body.stateId;
    const existingCity = await prisma.city.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        stateId
      },
      select: { id: true }
    });
    if (existingCity) {
      return res.status(409).json({ success: false, message: 'City already exists in this state. Same city name different state me allowed hai.' });
    }

    const d = await prisma.city.create({
      data: {
        name,
        pinCode: cleanText(req.body.pinCode || req.body.cityPinCode || req.body['City Pin Code'] || req.body['Pin Code']) || null,
        stateId
      }
    });
    res.status(201).json({ success: true, data: d });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

router.put('/cities/:id', adminOnly, async (req, res) => {
  try {
    const name = cleanText(req.body.name || req.body.cityName || req.body['City Name']);
    const stateId = req.body.stateId;
    const existingCity = await prisma.city.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        stateId,
        NOT: { id: req.params.id }
      },
      select: { id: true }
    });
    if (existingCity) {
      return res.status(409).json({ success: false, message: 'City already exists in this state. Same city name different state me allowed hai.' });
    }

    const d = await prisma.city.update({
      where: { id: req.params.id },
      data: {
        name,
        pinCode: cleanText(req.body.pinCode || req.body.cityPinCode || req.body['City Pin Code'] || req.body['Pin Code']) || null,
        stateId
      }
    });
    res.json({ success: true, data: d });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

router.delete('/cities/:id', adminOnly, async (req, res) => {
  try {
    await prisma.city.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Deleted' });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

// Bulk Import Routes
router.post('/countries/bulk', adminOnly, async (req, res) => {
  const { data } = req.body;
  if (!Array.isArray(data)) return res.status(400).json({ success: false, message: 'Invalid data' });
  try {
    const uniqueRows = new Map();
    for (const item of data) {
      const name = cleanText(item.name || item.countryName || item.Country || item['Country Name']);
      if (!name) continue;
      const key = mapKey(name);
      const code = cleanText(item.countryCode || item['Country Code'] || item['ISO Code'] || item.code || item.Code) || null;
      if (!uniqueRows.has(key)) uniqueRows.set(key, { name, code });
    }

    if (!uniqueRows.size) return res.json({ success: true, count: 0, skipped: data.length });
    const result = await prisma.country.createMany({
      data: [...uniqueRows.values()],
      skipDuplicates: true
    });
    res.json({ success: true, count: result.count, received: data.length, valid: uniqueRows.size });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

router.post('/states/bulk', adminOnly, async (req, res) => {
  const { data } = req.body;
  if (!Array.isArray(data)) return res.status(400).json({ success: false, message: 'Invalid data' });
  try {
    let countries = await prisma.country.findMany({ select: { id: true, name: true, code: true } });
    let { byName: countryByName, byCode: countryByCode } = buildCountryMaps(countries);
    const countryRowsToCreate = new Map();

    for (const item of data) {
      const countryName = cleanText(item.countryName || item.Country || item['Country Name']);
      const countryCode = cleanText(item.countryCode || item['Country Code'] || item['ISO Code']);
      const countryKnown = countryByName.has(mapKey(countryName)) || countryByCode.has(codeKey(countryCode));
      if (countryName && !countryKnown) {
        countryRowsToCreate.set(mapKey(countryName), {
          name: countryName,
          code: countryCode || null
        });
      }
    }

    let autoCreatedCountries = 0;
    if (countryRowsToCreate.size) {
      const result = await prisma.country.createMany({
        data: [...countryRowsToCreate.values()],
        skipDuplicates: true
      });
      autoCreatedCountries = result.count;
      countries = await prisma.country.findMany({ select: { id: true, name: true, code: true } });
      ({ byName: countryByName, byCode: countryByCode } = buildCountryMaps(countries));
    }

    const uniqueRows = new Map();
    let missingCountryRows = 0;
    let missingNameRows = 0;
    let duplicateRows = 0;
    const missingCountries = new Map();

    for (const item of data) {
      const name = cleanText(item.name || item.stateName || item.State || item['State Name']);
      const countryName = cleanText(item.countryName || item.Country || item['Country Name']);
      const countryCode = cleanText(item.countryCode || item['Country Code'] || item['ISO Code']);
      const countryId = countryByCode.get(codeKey(countryCode)) || countryByName.get(mapKey(countryName));
      if (!name) {
        missingNameRows += 1;
        continue;
      }
      if (!countryId) {
        missingCountryRows += 1;
        const missingCountry = countryName || countryCode || '(blank)';
        missingCountries.set(missingCountry, (missingCountries.get(missingCountry) || 0) + 1);
        continue;
      }
      const key = `${mapKey(name)}::${countryId}`;
      if (uniqueRows.has(key)) {
        duplicateRows += 1;
        continue;
      }
      const code = cleanText(item.stateCode || item['State Code'] || item.code || item.Code) || null;
      if (!uniqueRows.has(key)) uniqueRows.set(key, { name, code, countryId });
    }

    if (!uniqueRows.size) {
      return res.json({
        success: true,
        count: 0,
        received: data.length,
        valid: 0,
        autoCreatedCountries,
        missingCountryRows,
        missingNameRows,
        duplicateRows,
        missingCountries: topEntries(missingCountries),
        skipped: data.length
      });
    }
    const result = await prisma.state.createMany({
      data: [...uniqueRows.values()],
      skipDuplicates: true
    });
    res.json({
      success: true,
      count: result.count,
      received: data.length,
      valid: uniqueRows.size,
      autoCreatedCountries,
      missingCountryRows,
      missingNameRows,
      duplicateRows,
      existingRows: Math.max(0, uniqueRows.size - result.count),
      missingCountries: topEntries(missingCountries),
      skipped: data.length - uniqueRows.size
    });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

router.post('/cities/bulk', adminOnly, async (req, res) => {
  const { data } = req.body;
  if (!Array.isArray(data)) return res.status(400).json({ success: false, message: 'Invalid data' });
  try {
    let countries = await prisma.country.findMany({ select: { id: true, name: true, code: true } });
    let { byName: countryByName, byCode: countryByCode } = buildCountryMaps(countries);
    const countryRowsToCreate = new Map();

    for (const item of data) {
      const countryName = cleanText(item.countryName || item.Country || item['Country Name']);
      const countryCode = cleanText(item.countryCode || item['Country Code'] || item['ISO Code']);
      const countryKnown = countryByName.has(mapKey(countryName)) || countryByCode.has(codeKey(countryCode));
      if (countryName && !countryKnown) {
        countryRowsToCreate.set(mapKey(countryName), {
          name: countryName,
          code: countryCode || null
        });
      }
    }

    let autoCreatedCountries = 0;
    if (countryRowsToCreate.size) {
      const result = await prisma.country.createMany({
        data: [...countryRowsToCreate.values()],
        skipDuplicates: true
      });
      autoCreatedCountries = result.count;
      countries = await prisma.country.findMany({ select: { id: true, name: true, code: true } });
      ({ byName: countryByName, byCode: countryByCode } = buildCountryMaps(countries));
    }

    let states = await prisma.state.findMany({
      select: {
        id: true,
        name: true,
        code: true,
        countryId: true,
        country: { select: { name: true, code: true } }
      },
      orderBy: { name: 'asc' }
    });

    const buildStateMaps = () => {
      const byName = new Map();
      const byCode = new Map();
      const byNameCountry = new Map();
      const byCodeCountry = new Map();
      for (const state of states) {
        const stateNameKey = mapKey(state.name);
        const stateCodeKey = codeKey(state.code);
        if (!byName.has(stateNameKey)) byName.set(stateNameKey, state.id);
        if (stateCodeKey && !byCode.has(stateCodeKey)) byCode.set(stateCodeKey, state.id);
        byNameCountry.set(`${stateNameKey}::${state.countryId}`, state.id);
        if (stateCodeKey) byCodeCountry.set(`${stateCodeKey}::${state.countryId}`, state.id);
      }
      return { byName, byCode, byNameCountry, byCodeCountry };
    };

    let {
      byName: stateByName,
      byCode: stateByCode,
      byNameCountry: stateByNameCountry,
      byCodeCountry: stateByCodeCountry
    } = buildStateMaps();
    const stateRowsToCreate = new Map();

    for (const item of data) {
      const stateName = cleanText(item.stateName || item.State || item['State Name']);
      const stateCode = cleanText(item.stateCode || item['State Code']);
      const countryName = cleanText(item.countryName || item.Country || item['Country Name']);
      const countryCode = cleanText(item.countryCode || item['Country Code'] || item['ISO Code']);
      if (!stateName) continue;
      const countryId = countryByCode.get(codeKey(countryCode)) || countryByName.get(mapKey(countryName));
      if (!countryId) continue;
      const key = `${mapKey(stateName)}::${countryId}`;
      const stateKnown = stateByNameCountry.has(key)
        || (stateCode && stateByCodeCountry.has(`${codeKey(stateCode)}::${countryId}`));
      if (!stateKnown) {
        stateRowsToCreate.set(key, {
          name: stateName,
          code: stateCode || cleanText(item.code || item.Code) || null,
          countryId
        });
      }
    }

    let autoCreatedStates = 0;
    if (stateRowsToCreate.size) {
      const result = await prisma.state.createMany({
        data: [...stateRowsToCreate.values()],
        skipDuplicates: true
      });
      autoCreatedStates = result.count;
      states = await prisma.state.findMany({
        select: {
          id: true,
          name: true,
          code: true,
          countryId: true,
          country: { select: { name: true, code: true } }
        },
        orderBy: { name: 'asc' }
      });
      ({
        byName: stateByName,
        byCode: stateByCode,
        byNameCountry: stateByNameCountry,
        byCodeCountry: stateByCodeCountry
      } = buildStateMaps());
    }

    const uniqueRows = new Map();
    let missingNameRows = 0;
    let missingStateRows = 0;
    let duplicateRows = 0;
    const missingStates = new Map();

    for (const item of data) {
      const name = cleanText(item.cityName || item.City || item['City Name'] || item.name);
      const pinCode = cleanText(item.pinCode || item.cityPinCode || item['City Pin Code'] || item['Pin Code'] || item.pincode) || null;
      const stateName = cleanText(item.stateName || item.State || item['State Name']);
      const stateCode = cleanText(item.stateCode || item['State Code']);
      const countryName = cleanText(item.countryName || item.Country || item['Country Name']);
      const countryCode = cleanText(item.countryCode || item['Country Code'] || item['ISO Code']);
      const countryId = countryByCode.get(codeKey(countryCode)) || countryByName.get(mapKey(countryName));
      const stateId = countryId
        ? (
            (stateCode && stateByCodeCountry.get(`${codeKey(stateCode)}::${countryId}`))
            || stateByNameCountry.get(`${mapKey(stateName)}::${countryId}`)
          )
        : (
            (stateCode && stateByCode.get(codeKey(stateCode)))
            || stateByName.get(mapKey(stateName))
          );
      if (!name) {
        missingNameRows += 1;
        continue;
      }
      if (!stateId) {
        missingStateRows += 1;
        missingStates.set(stateName || '(blank)', (missingStates.get(stateName || '(blank)') || 0) + 1);
        continue;
      }
      const key = `${mapKey(name)}::${stateId}`;
      if (uniqueRows.has(key)) {
        duplicateRows += 1;
        continue;
      }
      uniqueRows.set(key, { name, pinCode, stateId });
    }

    if (!uniqueRows.size) {
      return res.json({
        success: true,
        count: 0,
        received: data.length,
        valid: 0,
        autoCreatedCountries,
        autoCreatedStates,
        missingNameRows,
        missingStateRows,
        duplicateRows,
        missingStates: topEntries(missingStates),
        skipped: data.length
      });
    }

    const uniqueCityRows = [...uniqueRows.values()];
    const existingCityKeys = new Set();
    for (let index = 0; index < uniqueCityRows.length; index += 5000) {
      const batch = uniqueCityRows.slice(index, index + 5000);
      const cityNameBatch = [...new Set(batch.map(row => row.name))];
      const stateIdBatch = [...new Set(batch.map(row => row.stateId))];
      const existingCities = await prisma.city.findMany({
        where: {
          name: { in: cityNameBatch },
          stateId: { in: stateIdBatch }
        },
        select: { name: true, stateId: true }
      });
      existingCities.forEach(city => existingCityKeys.add(`${mapKey(city.name)}::${city.stateId}`));
    }
    const rowsToCreate = uniqueCityRows.filter(row => !existingCityKeys.has(`${mapKey(row.name)}::${row.stateId}`));
    if (!rowsToCreate.length) {
      return res.json({
        success: true,
        count: 0,
        received: data.length,
        valid: uniqueRows.size,
        autoCreatedCountries,
        autoCreatedStates,
        missingNameRows,
        missingStateRows,
        duplicateRows,
        existingRows: uniqueRows.size,
        missingStates: topEntries(missingStates),
        skipped: data.length
      });
    }

    const result = await prisma.city.createMany({
      data: rowsToCreate,
      skipDuplicates: true
    });
    const alreadyExistingRows = uniqueCityRows.length - rowsToCreate.length;
    res.json({
      success: true,
      count: result.count,
      received: data.length,
      valid: uniqueRows.size,
      autoCreatedCountries,
      autoCreatedStates,
      missingNameRows,
      missingStateRows,
      duplicateRows,
      existingRows: alreadyExistingRows + Math.max(0, rowsToCreate.length - result.count),
      missingStates: topEntries(missingStates),
      skipped: data.length - uniqueRows.size
    });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

module.exports = router;
