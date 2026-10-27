import { useEffect, useState } from 'react'
import type { Picture } from '@shared/types'
import { api } from '../api'

/** Pictures in the watched folder, newest first, kept live by the main process. */
export function usePictures(): Picture[] {
  const [pictures, setPictures] = useState<Picture[]>([])
  useEffect(() => {
    let active = true
    api.listPictures().then((list) => {
      if (active) setPictures(list)
    })
    const unsubscribe = api.onPicturesChanged(setPictures)
    return () => {
      active = false
      unsubscribe()
    }
  }, [])
  return pictures
}
