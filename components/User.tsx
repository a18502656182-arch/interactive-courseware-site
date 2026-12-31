'use client'
import { createContext, useContext } from 'react'

export type Me = { name: string; member: boolean; label: string } | null
const Context = createContext<Me>(null)
export const useMe = () => useContext(Context)
export function UserProvider({ me, children }: { me: Me; children: React.ReactNode }) { return <Context value={me}>{children}</Context> }
