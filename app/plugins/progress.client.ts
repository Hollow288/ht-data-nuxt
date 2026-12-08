import { defineNuxtPlugin } from '#app'
import { useProgressStore } from '~/stores/progress'

export default defineNuxtPlugin((nuxtApp) => {
    const router = nuxtApp.$router
    const progress = useProgressStore()


    router.beforeEach((to, from, next) => {
        progress.requestStart()
        next()
    })
    router.afterEach(() => {
        progress.requestEnd()
    })

    router.onError((_err) => {
        progress.requestEnd()
    })
})
