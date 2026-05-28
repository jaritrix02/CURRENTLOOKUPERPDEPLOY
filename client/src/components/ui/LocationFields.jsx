import React, { useEffect, useMemo, useState } from 'react';
import api from '../../services/api';
import { SearchableSelect } from './SearchableSelect';

const sameText = (left, right) => String(left || '').trim().toLowerCase() === String(right || '').trim().toLowerCase();
const textValue = (value) => String(value || '').trim();
const objectText = (value) => {
  if (!value || typeof value !== 'object') return '';
  return textValue(value.name || value.label || value.code || value.isoCode || value.pinCode);
};
const locationText = (source, key) => {
  const direct = source?.[key];
  if (direct && typeof direct === 'object') return objectText(direct);
  return textValue(source?.[`${key}Name`] || direct);
};
const locationId = (source, key) => textValue(source?.[`${key}Id`] || source?.[key]?.id);
const locationCode = (source, key) => textValue(source?.[`${key}Code`] || source?.[key]?.code || source?.[key]?.isoCode);
const sameId = (left, right) => textValue(left) && textValue(left) === textValue(right);
const belongsToCountry = (state, country) => {
  if (!state || !country) return true;
  return sameId(state.countryId, country.id) ||
    sameId(state.country?.id, country.id) ||
    sameText(state.country?.name, country.name) ||
    sameText(state.country?.code, country.code) ||
    sameText(state.country?.isoCode, country.isoCode);
};
const belongsToState = (city, state) => {
  if (!city || !state) return true;
  return sameId(city.stateId, state.id) ||
    sameId(city.state?.id, state.id) ||
    sameText(city.state?.name, state.name) ||
    sameText(city.state?.code, state.code);
};

const FieldShell = ({ label, required, error, children }) => {
  const message = typeof error === 'string' ? error : error?.message;

  return (
    <div className="flex flex-col space-y-1">
      <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
      {message && <span className="text-[10px] font-bold text-red-500 mt-1">{message}</span>}
    </div>
  );
};

export default function LocationFields({
  value = {},
  onChange,
  errors = {},
  requiredCountry = false,
  requiredState = false,
  requiredCity = false,
  className = ''
}) {
  const [countries, setCountries] = useState([]);
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);
  const [cityMatches, setCityMatches] = useState([]);
  const [loadingCities, setLoadingCities] = useState(false);

  const countryValue = locationText(value, 'country');
  const stateValue = locationText(value, 'state');
  const cityValue = locationText(value, 'city');
  const countryIdValue = locationId(value, 'country');
  const stateIdValue = locationId(value, 'state');
  const cityIdValue = locationId(value, 'city');
  const countryCodeValue = locationCode(value, 'country');
  const stateCodeValue = locationCode(value, 'state');

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get('/locations/countries'),
      api.get('/locations/states')
    ]).then(([countryRes, stateRes]) => {
      if (!active) return;
      setCountries(countryRes.data.data || []);
      setStates(stateRes.data.data || []);
    }).catch(() => {
      if (!active) return;
      setCountries([]);
      setStates([]);
    });

    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!cityValue && !cityIdValue) {
      setCityMatches([]);
      return () => { active = false; };
    }

    api.post('/locations/cities/search', {
      all: true,
      minimal: 'true',
      cityIds: cityIdValue || '',
      search: cityIdValue ? '' : cityValue
    }, { skipMutationBroadcast: true }).then((res) => {
      if (!active) return;
      setCityMatches(res.data.data || []);
    }).catch(() => {
      if (!active) return;
      setCityMatches([]);
    });

    return () => { active = false; };
  }, [cityIdValue, cityValue]);

  const inferredCity = useMemo(() => {
    if (!cityValue && !cityIdValue) return null;
    return cityMatches.find(city =>
      sameId(city.id, cityIdValue) ||
      sameText(city.name, cityValue)
    ) || null;
  }, [cityIdValue, cityMatches, cityValue]);

  const inferredState = inferredCity?.state || null;

  const explicitCountryByText = useMemo(() => {
    if (!countryValue && !countryCodeValue) return null;
    return countries.find(country =>
      sameText(country.name, countryValue) ||
      sameText(country.code, countryValue) ||
      sameText(country.code, countryCodeValue) ||
      sameText(country.isoCode, countryCodeValue)
    ) || null;
  }, [countries, countryCodeValue, countryValue]);

  const explicitCountryById = useMemo(() => {
    if (!countryIdValue) return null;
    return countries.find(country => sameId(country.id, countryIdValue)) || null;
  }, [countries, countryCodeValue, countryIdValue, countryValue]);

  const explicitCountry = explicitCountryByText || explicitCountryById;

  const selectedStateFromAll = useMemo(() => {
    if (!stateValue && !stateIdValue && !stateCodeValue && !inferredState) return null;
    const findState = (predicate) => states.find(predicate) || null;
    const byText = (stateValue || stateCodeValue)
      ? findState(state => (
        sameText(state.name, stateValue) ||
        sameText(state.code, stateValue) ||
        sameText(state.code, stateCodeValue)
      ))
      : null;
    const byInferred = inferredState || null;
    const byId = stateIdValue ? findState(state => sameId(state.id, stateIdValue)) : null;
    return byText || byInferred || byId || null;
  }, [inferredState, states, stateCodeValue, stateIdValue, stateValue]);

  const selectedCountry = useMemo(() => {
    const stateCountry = selectedStateFromAll?.country || countries.find(country => sameId(country.id, selectedStateFromAll?.countryId));
    if (stateCountry && selectedStateFromAll && explicitCountryByText && !belongsToCountry(selectedStateFromAll, explicitCountryByText)) {
      return stateCountry;
    }
    if (explicitCountryByText) return explicitCountryByText;
    if (stateCountry && selectedStateFromAll && (!explicitCountryById || !belongsToCountry(selectedStateFromAll, explicitCountryById))) {
      return stateCountry;
    }
    return explicitCountryById || stateCountry || null;
  }, [countries, explicitCountryById, explicitCountryByText, selectedStateFromAll]);

  const statesForCountry = useMemo(() => {
    const selectedCountryId = selectedCountry?.id || countryIdValue;
    if (!selectedCountryId) return states;
    return states.filter(state => state.countryId === selectedCountryId || state.country?.id === selectedCountryId);
  }, [states, selectedCountry, countryIdValue]);

  const selectedState = useMemo(() => {
    if (!stateValue && !stateIdValue && !stateCodeValue) {
      return selectedCountry && selectedStateFromAll && !belongsToCountry(selectedStateFromAll, selectedCountry)
        ? null
        : selectedStateFromAll || null;
    }
    const byText = (stateValue || stateCodeValue)
      ? statesForCountry.find(state =>
        sameText(state.name, stateValue) ||
        sameText(state.code, stateValue) ||
        sameText(state.code, stateCodeValue)
      )
      : null;
    const byId = stateIdValue ? statesForCountry.find(state => sameId(state.id, stateIdValue)) : null;
    const candidate = byText || byId || selectedStateFromAll || null;
    return selectedCountry && candidate && !belongsToCountry(candidate, selectedCountry) ? null : candidate;
  }, [selectedCountry, statesForCountry, selectedStateFromAll, stateCodeValue, stateIdValue, stateValue]);

  useEffect(() => {
    let active = true;
    const queryStateId = selectedState?.id || stateIdValue;
    if (!queryStateId) {
      setCities([]);
      setLoadingCities(false);
      return () => { active = false; };
    }

    setLoadingCities(true);
    api.post('/locations/cities/search', {
      all: true,
      minimal: 'true',
      stateIds: queryStateId
    }, { skipMutationBroadcast: true }).then((res) => {
      if (!active) return;
      setCities(res.data.data || []);
    }).catch(() => {
      if (!active) return;
      setCities([]);
    }).finally(() => {
      if (active) setLoadingCities(false);
    });

    return () => { active = false; };
  }, [selectedState?.id, stateIdValue]);

  const selectedCity = useMemo(() => {
    if (!cityValue && !cityIdValue) return null;
    const byId = cityIdValue ? cities.find(city => sameId(city.id, cityIdValue)) : null;
    const byText = cityValue ? cities.find(city => sameText(city.name, cityValue)) : null;
    const candidate = byId || byText || inferredCity || null;
    if (selectedState && candidate && !belongsToState(candidate, selectedState)) return null;
    if (selectedCountry && candidate?.state && !belongsToCountry(candidate.state, selectedCountry)) return null;
    return candidate;
  }, [cities, cityIdValue, cityValue, inferredCity, selectedCountry, selectedState]);

  useEffect(() => {
    const next = {};
    if (selectedCountry?.id && (!sameId(countryIdValue, selectedCountry.id) || !sameText(countryValue, selectedCountry.name))) {
      next.countryId = selectedCountry.id;
      next.country = selectedCountry.name || countryValue;
    }
    if (selectedState?.id && (!sameId(stateIdValue, selectedState.id) || !sameText(stateValue, selectedState.name))) {
      next.stateId = selectedState.id;
      next.state = selectedState.name || stateValue;
      next.countryId = selectedState.country?.id || next.countryId || selectedCountry?.id || countryIdValue;
      next.country = selectedState.country?.name || next.country || selectedCountry?.name || countryValue;
    }
    if (selectedCity?.id && (!sameId(cityIdValue, selectedCity.id) || !sameText(cityValue, selectedCity.name) || (selectedCity.pinCode && value.pinCode !== selectedCity.pinCode))) {
      next.cityId = selectedCity.id;
      next.city = selectedCity.name || cityValue;
      next.pinCode = selectedCity.pinCode || value.pinCode || '';
      next.stateId = selectedCity.state?.id || next.stateId || selectedState?.id || stateIdValue;
      next.state = selectedCity.state?.name || next.state || selectedState?.name || stateValue;
      next.countryId = selectedCity.state?.country?.id || next.countryId || selectedCountry?.id || countryIdValue;
      next.country = selectedCity.state?.country?.name || next.country || selectedCountry?.name || countryValue;
    }
    if (Object.keys(next).length) patch(next);
  }, [
    cityIdValue,
    cityValue,
    countryIdValue,
    countryValue,
    selectedCity?.id,
    selectedCity?.name,
    selectedCity?.pinCode,
    selectedCountry?.id,
    selectedCountry?.name,
    selectedState?.id,
    selectedState?.name,
    stateIdValue,
    stateValue,
    value.pinCode
  ]);

  const countryOptions = useMemo(() => countries.map(country => ({
    value: country.id,
    label: `${country.name || 'COUNTRY'}${country.code ? ` (${country.code})` : ''}`,
    subLabel: country.code ? `Country Code: ${country.code}` : '',
    record: country
  })), [countries]);

  const stateOptions = useMemo(() => {
    const rows = selectedState && !statesForCountry.some(state => sameId(state.id, selectedState.id))
      ? [selectedState, ...statesForCountry]
      : statesForCountry;
    return rows.map(state => ({
    value: state.id,
    label: `${state.name || 'STATE'}${state.code ? ` (${state.code})` : ''}`,
    subLabel: state.country?.name || selectedCountry?.name || '',
    record: state
    }));
  }, [selectedCountry, selectedState, statesForCountry]);

  const cityOptions = useMemo(() => cities.map(city => ({
    value: city.id,
    label: `${city.name || 'CITY'}${city.pinCode ? ` - ${city.pinCode}` : ''}`,
    subLabel: [city.state?.name, city.state?.country?.name].filter(Boolean).join(' / '),
    record: city
  })), [cities]);

  const patch = (next) => onChange?.(next);

  return (
    <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${className}`}>
      <FieldShell label="Country" required={requiredCountry} error={errors.country || errors.countryId}>
        <SearchableSelect
          options={countryOptions}
          value={selectedCountry?.id || countryIdValue || ''}
          onChange={(countryId) => {
            const country = countries.find(item => item.id === countryId);
            patch({
              countryId: country?.id || '',
              country: country?.name || '',
              stateId: '',
              state: '',
              cityId: '',
              city: '',
              pinCode: ''
            });
          }}
          placeholder="Select country..."
        />
      </FieldShell>

      <FieldShell label="State" required={requiredState} error={errors.state || errors.stateId}>
        <SearchableSelect
          options={stateOptions}
          value={selectedState?.id || stateIdValue || ''}
          onChange={(stateId) => {
            const state = states.find(item => item.id === stateId);
            patch({
              countryId: state?.country?.id || selectedCountry?.id || countryIdValue || '',
              country: state?.country?.name || selectedCountry?.name || countryValue,
              stateId: state?.id || '',
              state: state?.name || '',
              cityId: '',
              city: '',
              pinCode: ''
            });
          }}
          placeholder={selectedCountry || countryIdValue ? 'Select state...' : 'Select country first...'}
          disabled={!selectedCountry && !countryIdValue}
        />
      </FieldShell>

      <FieldShell label="City" required={requiredCity} error={errors.city || errors.cityId}>
        <SearchableSelect
          options={cityOptions}
          value={selectedCity?.id || cityIdValue || ''}
          onChange={(cityId) => {
            const city = cities.find(item => item.id === cityId);
            patch({
              countryId: city?.state?.country?.id || selectedCountry?.id || countryIdValue || '',
              country: city?.state?.country?.name || selectedCountry?.name || countryValue,
              stateId: city?.state?.id || selectedState?.id || stateIdValue || '',
              state: city?.state?.name || selectedState?.name || stateValue,
              cityId: city?.id || '',
              city: city?.name || '',
              pinCode: city?.pinCode || ''
            });
          }}
          placeholder={!selectedState ? 'Select state first...' : loadingCities ? 'Loading cities...' : 'Select city...'}
          disabled={!selectedState || loadingCities}
        />
      </FieldShell>

      <FieldShell label="City PIN Code" error={errors.pinCode}>
        <input
          className="input-field font-bold uppercase"
          value={value.pinCode || ''}
          onChange={(event) => patch({ pinCode: event.target.value.toUpperCase() })}
          placeholder="Auto from city master"
        />
      </FieldShell>
    </div>
  );
}
