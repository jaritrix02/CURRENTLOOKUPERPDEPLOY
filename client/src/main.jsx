import React from 'react'
import ReactDOM from 'react-dom/client'
import { Provider } from 'react-redux'
import { store } from './store'
import App from './App'
import './index.css'

const blockAccidentalNumberInputChanges = () => {
  const isNumberInput = target => target instanceof HTMLInputElement && target.type === 'number'

  document.addEventListener('wheel', event => {
    if (!isNumberInput(document.activeElement)) return
    event.preventDefault()
  }, { passive: false })

  document.addEventListener('keydown', event => {
    if (!isNumberInput(event.target)) return
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') event.preventDefault()
  })
}

blockAccidentalNumberInputChanges()

ReactDOM.createRoot(document.getElementById('root')).render(
  <Provider store={store}>
    <App />
  </Provider>
)
